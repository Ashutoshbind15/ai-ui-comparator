import type { OpencodeClient } from "@opencode-ai/sdk";
import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { getSession } from "./data/access";
import {
  type StarterTemplateId,
  getStarterSystemPrompt,
  getStarterTemplate,
} from "./starters";
import { sessionEventManager } from "./events";
import { stopDevServer } from "./dev-server-registry";
import {
  assertInsideWorkspaceRoot,
  getBatchRootFromSessionPath,
  resolveSessionPathForDbSession,
} from "./session-paths";

// ==================== OPENCODE HELPERS ====================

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

// ==================== FILESYSTEM / PROJECT SETUP ====================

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

function buildOpencodeProjectId(projectDir: string): string {
  return createHash("sha1").update(path.resolve(projectDir)).digest("hex");
}

async function writeOpencodeProjectId(projectDir: string): Promise<void> {
  // Opencode reads `.git/opencode` before falling back to git history.
  // This keeps sibling session repos distinct even if their initial commits match.
  await fs.promises.writeFile(
    path.join(projectDir, ".git", "opencode"),
    buildOpencodeProjectId(projectDir),
    "utf8",
  );
}

/** `absoluteProjectDir` must be an absolute path under SESSION_WORK_ROOT. */
export const configureSubDirectory = async (
  absoluteProjectDir: string,
  sessionId: number,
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
  await writeOpencodeProjectId(projectDir);
  await runCommand("git", ["add", "."], projectDir);
  await runCommand(
    "git",
    ["commit", "-m", `initial session ${sessionId}`, "--allow-empty"],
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

// ==================== SESSION / BATCH CLEANUP ====================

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
