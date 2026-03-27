import type { OpencodeClient } from "@opencode-ai/sdk";
import fs from "fs";
import path from "path";
import { spawn, ChildProcess } from "child_process";
import {
  updateSingularTurn,
  updateDevServerStatus,
  getSession,
} from "./data/access";
import {
  type StarterTemplateId,
  getStarterSystemPrompt,
  getStarterTemplate,
} from "./starters";
import { sessionEventManager } from "./events";

// Store running dev server processes by session ID
const devServerProcesses = new Map<number, ChildProcess>();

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

export const prompt = async (
  client: OpencodeClient,
  opencodeSessionId: string,
  dbSessionId: number,
  userPrompt: string,
  modelId: string,
  providerId: string,
  finalDirPath: string,
  starterTemplateId: StarterTemplateId,
) => {
  const systemPrompt = getStarterSystemPrompt(starterTemplateId);
  const response = await client.session.prompt({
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
    await updateSingularTurn(
      dbSessionId,
      "failed",
      response.error.data as string,
    );
    throw new Error(response.error.data as string);
  } else {
    await updateSingularTurn(dbSessionId, "completed", undefined, new Date());
  }
};

export const getSessionMessages = async (
  client: OpencodeClient,
  sessionId: string,
) => {
  const messages = await client.session.messages({
    path: {
      id: sessionId,
    },
  });
  return messages;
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

export const configureSubDirectory = async (
  subdirPath: string,
  starterTemplateId: StarterTemplateId,
) => {
  const starter = getStarterTemplate(starterTemplateId);
  const parentDir = path.dirname(subdirPath);
  if (parentDir && parentDir !== "." && !fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  if (fs.existsSync(subdirPath)) {
    throw new Error(`Directory already exists: ${subdirPath}`);
  }

  if (!fs.existsSync(starter.templatePath)) {
    throw new Error(
      `Starter template directory not found: ${starter.templatePath}`,
    );
  }

  await fs.promises.cp(starter.templatePath, subdirPath, { recursive: true });

  for (const relativePath of starter.setup.cleanupPaths ?? []) {
    const targetPath = path.join(subdirPath, relativePath);
    if (fs.existsSync(targetPath)) {
      await fs.promises.rm(targetPath, { recursive: true, force: true });
    }
  }

  await runCommand(
    starter.setup.installCommand,
    starter.setup.installArgs,
    subdirPath,
    process.env,
  );
};

// ==================== DEV SERVER MANAGEMENT ====================

// Start a dev server for a session on a specific port
export const startDevServer = async (
  sessionId: number,
  directory: string,
  port: number,
): Promise<{ success: boolean; error?: string }> => {
  // Check if process already running for this session
  if (devServerProcesses.has(sessionId)) {
    return { success: true }; // Already running
  }

  if (!fs.existsSync(directory)) {
    await updateDevServerStatus(sessionId, "error");
    return { success: false, error: `Directory not found: ${directory}` };
  }

  // Mark dev server as starting NOW (when we actually start it)
  await updateDevServerStatus(sessionId, "starting");

  return new Promise((resolve) => {
    try {
      const child = spawn("pnpm", ["dev", "--port", port.toString()], {
        cwd: directory,
        stdio: ["ignore", "pipe", "pipe"],
        detached: true, // Create own process group so we can kill the whole tree
      });

      devServerProcesses.set(sessionId, child);

      // Track if we've resolved yet
      let resolved = false;

      // Listen for output to detect when server is ready
      child.stdout?.on("data", async (data) => {
        const output = data.toString();
        console.log(`[Session ${sessionId}] stdout:`, output);

        // Vite outputs "Local:" when the server is ready
        if (
          !resolved &&
          (output.includes("Local:") || output.includes("localhost"))
        ) {
          resolved = true;
          await updateDevServerStatus(sessionId, "running", child.pid);
          resolve({ success: true });
        }
      });

      child.stderr?.on("data", (data) => {
        console.error(`[Session ${sessionId}] stderr:`, data.toString());
      });

      child.on("error", async (error) => {
        console.error(`[Session ${sessionId}] Process error:`, error);
        devServerProcesses.delete(sessionId);
        await updateDevServerStatus(sessionId, "error");
        if (!resolved) {
          resolved = true;
          resolve({ success: false, error: error.message });
        }
      });

      child.on("close", async (code) => {
        console.log(`[Session ${sessionId}] Process exited with code ${code}`);
        devServerProcesses.delete(sessionId);
        // Only update to stopped if it was running, not if it errored
        const currentStatus = code === 0 ? "stopped" : "error";
        await updateDevServerStatus(sessionId, currentStatus);
      });

      // Timeout for server startup
      setTimeout(async () => {
        if (!resolved) {
          resolved = true;
          // Assume it's running even if we didn't see the magic string
          await updateDevServerStatus(sessionId, "running", child.pid);
          resolve({ success: true });
        }
      }, 10000); // 10 second timeout
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      resolve({ success: false, error: errorMessage });
    }
  });
};

// Helper to kill a process and its children by PID
const killProcessTree = async (pid: number): Promise<boolean> => {
  return new Promise((resolve) => {
    const finish = () => resolve(true);
    const timeout = setTimeout(finish, 5000);

    // Use pkill to kill child processes first, then kill the main process
    const pkill = spawn("pkill", ["-P", pid.toString()], {
      stdio: "ignore",
    });

    pkill.on("close", () => {
      // Now kill the main process
      try {
        process.kill(pid, "SIGTERM");
      } catch (e) {
        // Process might already be dead
      }

      // Give it a moment, then force kill
      setTimeout(() => {
        try {
          process.kill(pid, "SIGKILL");
        } catch (e) {
          // Already dead, which is fine
        }
        clearTimeout(timeout);
        finish();
      }, 500);
    });

    pkill.on("error", () => {
      // pkill failed, try direct kill
      try {
        process.kill(pid, "SIGKILL");
      } catch (e) {
        // Already dead
      }
      clearTimeout(timeout);
      finish();
    });
  });
};

// Helper to kill any process using a specific port
const killProcessOnPort = async (port: number): Promise<boolean> => {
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

// Stop a dev server for a session
export const stopDevServer = async (sessionId: number): Promise<boolean> => {
  const proc = devServerProcesses.get(sessionId);

  // First, try to get session info from DB for the PID and port
  const session = await getSession(sessionId);
  const dbPid = session?.devServerPid;
  const port = session?.port;

  // Track if we've done cleanup
  let cleanedUp = false;
  const cleanup = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    devServerProcesses.delete(sessionId);
    await updateDevServerStatus(sessionId, "stopped", null);
  };

  // Strategy 1: Kill the tracked process group if we have it
  if (proc && proc.pid) {
    console.log(
      `[Session ${sessionId}] Killing tracked process group (PID: ${proc.pid})`,
    );
    try {
      // Kill the entire process group (negative PID kills the group)
      // This works because we spawn with detached: true
      process.kill(-proc.pid, "SIGTERM");
    } catch (e) {
      console.log(
        `[Session ${sessionId}] SIGTERM to group failed, trying SIGKILL`,
      );
      try {
        process.kill(-proc.pid, "SIGKILL");
      } catch (e2) {
        // Group might already be dead
      }
    }

    // Give it a moment to die
    await new Promise((r) => setTimeout(r, 500));

    // Force kill if still alive
    try {
      process.kill(-proc.pid, "SIGKILL");
    } catch (e) {
      // Already dead, which is fine
    }
  }

  // Strategy 2: Kill by stored PID from database (for server restarts)
  if (dbPid) {
    console.log(`[Session ${sessionId}] Killing by stored PID: ${dbPid}`);
    await killProcessTree(dbPid);
  }

  // Strategy 3: ALWAYS try to kill any process on the port (safety net)
  // This ensures we clean up even if strategies 1 & 2 missed something
  if (port) {
    console.log(`[Session ${sessionId}] Killing processes on port: ${port}`);
    await killProcessOnPort(port);
  }

  await cleanup();
  return true;
};

// Check if a dev server is running for a session
export const isDevServerRunning = (sessionId: number): boolean => {
  return devServerProcesses.has(sessionId);
};

// Get all running dev server session IDs
export const getRunningDevServerSessions = (): number[] => {
  return Array.from(devServerProcesses.keys());
};

/** Resolve stored path the same way as at batch creation (handles relative DB values). */
function resolveSessionDirectory(dir: string): string {
  if (!dir || !dir.trim()) return "";
  const trimmed = dir.trim();
  return path.isAbsolute(trimmed)
    ? path.normalize(trimmed)
    : path.resolve(process.cwd(), trimmed);
}

/**
 * Directory for the batch under cwd/tmp (parent of each session project dir), or null if not under tmp.
 */
export function getBatchDirFromSessionDirectory(
  sessionDir: string,
): string | null {
  const resolved = resolveSessionDirectory(sessionDir);
  if (!resolved) return null;
  const parent = path.dirname(resolved);
  const tmpRoot = path.resolve(process.cwd(), "tmp");
  const normParent = path.normalize(parent);
  const normTmp = path.normalize(tmpRoot);
  if (normParent === normTmp) return null;
  if (!normParent.startsWith(normTmp + path.sep)) return null;
  return parent;
}

/** Best-effort: remove batch folder if it is empty (sibling sessions still present → skip). */
async function tryRemoveEmptyBatchParent(sessionDirRaw: string): Promise<void> {
  const batchDir = getBatchDirFromSessionDirectory(sessionDirRaw);
  if (!batchDir || !fs.existsSync(batchDir)) return;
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
 * Remove the batch directory under tmp/ and everything inside (leftovers, non-empty).
 * Safe only when no sessions remain for that batch.
 */
export async function removeBatchDirectoryIfExists(
  sessionDirRaw: string,
): Promise<void> {
  const batchDir = getBatchDirFromSessionDirectory(sessionDirRaw);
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
  | { ok: true; sessionDirectory: string }
  | { ok: false; reason: "not_found" }
> {
  const session = await getSession(sessionId);
  if (!session) {
    return { ok: false, reason: "not_found" };
  }

  const sessionDirectory = session.directory;

  sessionEventManager.stopListening(sessionId);
  try {
    await stopDevServer(sessionId);
  } catch (err) {
    console.error(
      `[Session ${sessionId}] stopDevServer during deletion:`,
      err instanceof Error ? err.message : err,
    );
  }

  const dir = resolveSessionDirectory(sessionDirectory);
  if (dir && fs.existsSync(dir)) {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }

  await tryRemoveEmptyBatchParent(sessionDirectory);

  return { ok: true, sessionDirectory };
}
