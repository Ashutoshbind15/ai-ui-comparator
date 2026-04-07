import type { OpencodeClient } from "@opencode-ai/sdk";
import fs from "fs";
import path from "path";
import { spawn, ChildProcess } from "child_process";
import { getSession } from "./data/access";
import { getSessionPort, releasePort } from "./ports";
import {
  type StarterTemplateId,
  getStarterSystemPrompt,
  getStarterTemplate,
} from "./starters";
import { sessionEventManager } from "./events";
import {
  assertInsideWorkspaceRoot,
  getBatchRootFromSessionPath,
  resolveSessionPathForDbSession,
} from "./session-paths";

// ==================== IN-MEMORY DEV SERVER STATE ====================

export type DevServerStatus = "stopped" | "starting" | "running" | "error";

interface DevServerEntry {
  process: ChildProcess;
  status: DevServerStatus;
}

const devServers = new Map<number, DevServerEntry>();

export function getDevServerStatus(sessionId: number): DevServerStatus {
  return devServers.get(sessionId)?.status ?? "stopped";
}

export function getRunningDevServerSessionIds(): number[] {
  const ids: number[] = [];
  for (const [id, entry] of devServers) {
    if (entry.status === "running" || entry.status === "starting") {
      ids.push(id);
    }
  }
  return ids;
}

export const createOpencodeSession = async (
  client: OpencodeClient,
  directory: string,
) => {
  const session = await client.session.create({
    body: {
      title: "Client Session",
    },
    query: {
      directory,
    },
  });

  return session;
};

export const getProviders = async (client: OpencodeClient) => {
  const providers = await client.config.providers();
  if (providers.error) {
    throw new Error(providers.error as string);
  }
  return providers.data;
};

/**
 * Fire-and-forget: tell the opencode server to start processing the prompt
 * asynchronously.  This calls `POST /session/{id}/prompt_async` which returns
 * 204 immediately — the actual work is tracked via SSE events.
 */
export const promptAsync = async (
  client: OpencodeClient,
  opencodeSessionId: string,
  userPrompt: string,
  modelId: string,
  providerId: string,
  finalDirPath: string,
  starterTemplateId: StarterTemplateId,
) => {
  const systemPrompt = getStarterSystemPrompt(starterTemplateId);
  const response = await client.session.promptAsync({
    body: {
      ...(systemPrompt ? { system: systemPrompt } : {}),
      parts: [
        {
          type: "text",
          text: userPrompt,
        },
      ],
      model: {
        providerID: providerId,
        modelID: modelId,
      },
    },
    path: {
      id: opencodeSessionId,
    },
    query: {
      directory: finalDirPath,
    },
  });
  if (response.error) {
    throw new Error(response.error.data as string);
  }
};

const runCommand = async (
  command: string,
  args: string[],
  cwd: string,
  env?: NodeJS.ProcessEnv,
) => {
  const exitCode = await new Promise<number>((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: "inherit",
      env,
    });

    child.on("close", (code) => {
      resolve(code ?? 1);
    });

    child.on("error", (err) => {
      reject(err);
    });
  });

  if (exitCode !== 0) {
    throw new Error(
      `Command failed with exit code ${exitCode}: ${command} ${args.join(" ")}`,
    );
  }
};

/** `absoluteProjectDir` must be an absolute path under SESSION_WORK_ROOT. */
export const configureSubDirectory = async (
  absoluteProjectDir: string,
  starterTemplateId: StarterTemplateId,
) => {
  const projectDir = path.resolve(absoluteProjectDir);
  assertInsideWorkspaceRoot(projectDir);
  const starter = getStarterTemplate(starterTemplateId);

  const batchDir = path.dirname(projectDir);
  if (batchDir === projectDir) {
    throw new Error(`Invalid session project path (no parent): ${projectDir}`);
  }
  assertInsideWorkspaceRoot(batchDir);
  await fs.promises.mkdir(batchDir, { recursive: true });

  if (fs.existsSync(projectDir)) {
    throw new Error(`Directory already exists: ${projectDir}`);
  }

  if (!fs.existsSync(starter.templatePath)) {
    throw new Error(
      `Starter template directory not found: ${starter.templatePath}`,
    );
  }

  await fs.promises.cp(starter.templatePath, projectDir, { recursive: true });

  // Isolate from parent git repo so opencode treats this as its own project
  await runCommand("git", ["init"], projectDir);
  await runCommand("git", ["add", "."], projectDir);
  await runCommand(
    "git",
    ["commit", "-m", "initial", "--allow-empty"],
    projectDir,
    {
      ...process.env,
      GIT_AUTHOR_NAME: "init",
      GIT_AUTHOR_EMAIL: "init@init",
      GIT_COMMITTER_NAME: "init",
      GIT_COMMITTER_EMAIL: "init@init",
    },
  );

  for (const relativePath of starter.setup.cleanupPaths ?? []) {
    const targetPath = path.join(projectDir, relativePath);
    if (fs.existsSync(targetPath)) {
      await fs.promises.rm(targetPath, { recursive: true, force: true });
    }
  }

  await runCommand(
    starter.setup.installCommand,
    starter.setup.installArgs,
    projectDir,
    process.env,
  );
};

// ==================== DEV SERVER MANAGEMENT ====================

/** Patterns in Vite stderr that indicate an unrecoverable startup failure. */
const FATAL_STDERR_PATTERNS = [
  /port\s.+\sis already in use/i,
  /EADDRINUSE/,
  /EACCES/,
  /Cannot find module/,
];

export const startDevServer = async (
  sessionId: number,
  directory: string,
  port: number,
): Promise<{ success: boolean; error?: string }> => {
  // Check liveness of any existing entry before short-circuiting.
  const existing = devServers.get(sessionId);
  if (existing) {
    const isAlive =
      existing.process?.pid != null && existing.process.exitCode === null;
    if (isAlive) {
      return { success: true };
    }
    // Stale entry — clean it up and proceed with a fresh start.
    devServers.delete(sessionId);
  }

  assertInsideWorkspaceRoot(directory);

  if (!fs.existsSync(directory)) {
    return { success: false, error: `Directory not found: ${directory}` };
  }

  return new Promise((resolve) => {
    try {
      const child = spawn(
        "pnpm",
        ["dev", "--port", port.toString(), "--strictPort"],
        {
          cwd: directory,
          stdio: ["ignore", "pipe", "pipe"],
          detached: true,
        },
      );

      devServers.set(sessionId, { process: child, status: "starting" });

      let resolved = false;

      const succeed = () => {
        if (resolved) return;
        resolved = true;
        const entry = devServers.get(sessionId);
        if (entry) entry.status = "running";
        resolve({ success: true });
      };

      const fail = (reason: string) => {
        if (resolved) return;
        resolved = true;
        devServers.delete(sessionId);
        releasePort(sessionId);
        resolve({ success: false, error: reason });
      };

      child.stdout?.on("data", (data) => {
        const output = data.toString();
        console.log(`[Session ${sessionId}] stdout:`, output);

        // Parse the actual port from Vite's "Local: http://localhost:PORT/"
        // output and verify it matches the allocated port. This catches
        // mismatches even if --strictPort is somehow bypassed.
        const localMatch = output.match(/Local:\s+https?:\/\/[^:]+:(\d+)/);
        if (localMatch) {
          const actualPort = Number(localMatch[1]);
          if (actualPort === port) {
            succeed();
          } else {
            fail(
              `Port mismatch: allocated ${port} but Vite bound to ${actualPort}`,
            );
          }
        }
      });

      // Detect fatal Vite errors on stderr instead of silently logging.
      child.stderr?.on("data", (data) => {
        const output = data.toString();
        console.error(`[Session ${sessionId}] stderr:`, output);

        if (FATAL_STDERR_PATTERNS.some((re) => re.test(output))) {
          fail(`Dev server fatal error: ${output.trim()}`);
        }
      });

      child.on("error", (error) => {
        console.error(`[Session ${sessionId}] Process error:`, error);
        fail(error.message);
      });

      // If the process exits before we've resolved, that is always
      // a failure — report it immediately instead of leaving the promise
      // dangling for the timeout.  If it exits after a successful start
      // (runtime crash), clean up the stale in-memory state.
      child.on("close", (code) => {
        console.log(`[Session ${sessionId}] Process exited with code ${code}`);
        if (!resolved) {
          fail(`Process exited with code ${code} before confirming startup`);
        } else {
          // Process died after a successful startup — clean up stale state
          // so the port can be recycled and the frontend sees "stopped".
          devServers.delete(sessionId);
          releasePort(sessionId);
        }
      });

      // Timeout is a fallback for slow starts. Only treat it as success when
      // the child process is genuinely still alive.
      setTimeout(() => {
        if (resolved) return;

        const entry = devServers.get(sessionId);
        const isAlive =
          entry?.process?.pid != null && entry.process.exitCode === null;

        if (isAlive) {
          succeed();
        } else {
          fail("Dev server did not confirm startup within 10 seconds");
        }
      }, 10_000);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      resolve({ success: false, error: errorMessage });
    }
  });
};

// Helper to kill any process using a specific port
export const killProcessOnPort = async (port: number): Promise<boolean> => {
  return new Promise((resolve) => {
    // Use fuser to find and kill processes on the port
    const fuser = spawn("fuser", ["-k", `${port}/tcp`], {
      stdio: "ignore",
    });

    fuser.on("close", (code) => {
      console.log(`[Port ${port}] fuser exited with code ${code}`);
      resolve(true);
    });

    fuser.on("error", (err) => {
      console.log(`[Port ${port}] fuser error:`, err.message);
      resolve(false);
    });

    // Timeout fallback
    setTimeout(() => resolve(true), 3000);
  });
};

export const stopDevServer = async (sessionId: number): Promise<boolean> => {
  const entry = devServers.get(sessionId);
  const port = getSessionPort(sessionId);

  if (entry?.process?.pid) {
    console.log(
      `[Session ${sessionId}] Killing tracked process group (PID: ${entry.process.pid})`,
    );
    try {
      process.kill(-entry.process.pid, "SIGTERM");
    } catch {
      try {
        process.kill(-entry.process.pid, "SIGKILL");
      } catch {
        // already dead
      }
    }

    await new Promise((r) => setTimeout(r, 500));

    try {
      process.kill(-entry.process.pid, "SIGKILL");
    } catch {
      // already dead
    }
  }

  if (port) {
    console.log(`[Session ${sessionId}] Killing processes on port: ${port}`);
    await killProcessOnPort(port);
  }

  devServers.delete(sessionId);
  releasePort(sessionId);
  return true;
};

/** Best-effort: remove batch folder if it is empty (sibling sessions still present → skip). */
async function tryRemoveEmptyBatchParent(
  sessionAbsolutePath: string,
): Promise<void> {
  const batchDir = path.dirname(path.resolve(sessionAbsolutePath));
  try {
    assertInsideWorkspaceRoot(batchDir);
  } catch {
    return;
  }
  if (!fs.existsSync(batchDir)) return;
  try {
    const entries = await fs.promises.readdir(batchDir);
    if (entries.length === 0) {
      await fs.promises.rm(batchDir, { recursive: true, force: true });
    }
  } catch {
    // ignore
  }
}

/**
 * Remove the batch directory (parent of the session project dir) and everything inside.
 * Safe only when no sessions remain for that batch.
 * @param sessionAbsolutePath Any session's resolved absolute project path under the batch.
 */
export async function removeBatchDirectoryIfExists(
  sessionAbsolutePath: string,
): Promise<void> {
  const batchDir = getBatchRootFromSessionPath(sessionAbsolutePath);
  if (!batchDir || !fs.existsSync(batchDir)) return;
  await fs.promises.rm(batchDir, { recursive: true, force: true });
}

/**
 * Stop SSE + dev server and remove the session project directory from disk.
 * Caller must delete the DB row afterward.
 */
export async function prepareSessionDeletion(
  sessionId: number,
): Promise<
  { ok: true; sessionDirectory: string } | { ok: false; reason: "not_found" }
> {
  const session = await getSession(sessionId);
  if (!session) {
    return { ok: false, reason: "not_found" };
  }

  const sessionDirectory = resolveSessionPathForDbSession(session);

  sessionEventManager.stopListening(sessionId);
  try {
    await stopDevServer(sessionId);
  } catch (err) {
    console.error(
      `[Session ${sessionId}] stopDevServer during deletion:`,
      err instanceof Error ? err.message : err,
    );
  }

  assertInsideWorkspaceRoot(sessionDirectory);
  if (fs.existsSync(sessionDirectory)) {
    await fs.promises.rm(sessionDirectory, { recursive: true, force: true });
  }

  await tryRemoveEmptyBatchParent(sessionDirectory);

  return { ok: true, sessionDirectory };
}
