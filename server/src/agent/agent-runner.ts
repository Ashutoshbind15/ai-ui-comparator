import { spawn, type ChildProcess } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SandboxManager,
  type SandboxRuntimeConfig,
} from "@anthropic-ai/sandbox-runtime";
import type { ThinkingLevel } from "@earendil-works/pi-agent-core";
import { getWorkspaceRoot } from "../session-paths.js";
import { attachWorkerChild } from "./worker-child.js";

const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;

const WORKER_PATH = fileURLToPath(new URL("./worker.ts", import.meta.url));
const SERVER_ROOT = path.resolve(path.dirname(WORKER_PATH), "../..");
const PROJECT_ROOT = path.resolve(SERVER_ROOT, "..");

export interface RunAgentOptions {
  sessionId: number;
  workingDir: string;
  modelId: string;
  thinkingLevel: ThinkingLevel;
  systemPrompt: string;
  prompt: string;
  /** Kill the worker after this many ms. Default 30 minutes. */
  timeoutMs?: number;
}

export interface RunAgentResult {
  exitCode: number | null;
  errorMessage?: string;
}

const activeWorkers = new Map<number, ChildProcess>();

let sandboxReady: Promise<void> | null = null;

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function buildWorkerEnv(): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    USER: process.env.USER,
    TMPDIR: process.env.TMPDIR ?? "/tmp",
    NODE_ENV: process.env.NODE_ENV,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    SESSION_WORK_ROOT: process.env.SESSION_WORK_ROOT,
    NODE_USE_ENV_PROXY: "1",
  };
}

function nodeInstallRoot(execPath: string): string {
  // e.g. .../node/25.9.0/bin/node → .../node/25.9.0
  return path.dirname(path.dirname(path.resolve(execPath)));
}

async function ensureSandboxInitialized(): Promise<void> {
  if (!sandboxReady) {
    sandboxReady = (async () => {
      const home = os.homedir();
      const workspaceRoot = getWorkspaceRoot();
      const config: SandboxRuntimeConfig = {
        filesystem: {
          denyRead: [home],
          allowRead: [
            workspaceRoot,
            PROJECT_ROOT,
            SERVER_ROOT,
            nodeInstallRoot(process.execPath),
            "/tmp",
          ],
          allowWrite: [workspaceRoot, "/tmp"],
          denyWrite: [".env"],
        },
        network: {
          // Only OpenRouter for now; broader allowlist will come from the UI later.
          allowedDomains: ["openrouter.ai", "*.openrouter.ai"],
          deniedDomains: [],
          // tsx CLI uses unix-domain sockets for its loader IPC
          allowAllUnixSockets: true,
        },
      };
      await SandboxManager.initialize(config);
      console.log("[agent-runner] Sandbox runtime initialized");
    })();
  }
  await sandboxReady;
}

async function spawnWorker(env: NodeJS.ProcessEnv): Promise<ChildProcess> {
  await ensureSandboxInitialized();

  const sandboxedCommand = await SandboxManager.wrapWithSandbox(
    `npx tsx ${shellQuote(WORKER_PATH)}`,
  );

  return spawn(sandboxedCommand, {
    shell: true,
    cwd: SERVER_ROOT,
    env,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

/**
 * Run one agent turn in a sandboxed child process. Slim events are pushed into
 * {@link sessionEventManager} via NDJSON on stdout.
 *
 * Caller must ensure {@link hasActiveAgentWorker} is false for this session.
 * `OPENROUTER_API_KEY` is validated at server startup. Sandbox is required.
 */
export async function runAgentInWorker(
  opts: RunAgentOptions,
): Promise<RunAgentResult> {
  const {
    sessionId,
    workingDir,
    modelId,
    thinkingLevel,
    systemPrompt,
    prompt,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = opts;

  const child = await spawnWorker(buildWorkerEnv());

  activeWorkers.set(sessionId, child);
  console.log(
    `[agent-runner] Started worker for session ${sessionId} (pid=${child.pid ?? "?"})`,
  );

  try {
    return await attachWorkerChild({
      sessionId,
      child,
      startMessage: {
        type: "start",
        sessionId,
        workingDir,
        modelId,
        thinkingLevel,
        systemPrompt,
        prompt,
      },
      timeoutMs,
    });
  } finally {
    activeWorkers.delete(sessionId);
  }
}

/** Kill a running worker for a session (best-effort). */
export function killAgentWorker(
  sessionId: number,
  signal: NodeJS.Signals = "SIGTERM",
): boolean {
  const child = activeWorkers.get(sessionId);
  if (!child) return false;

  console.log(
    `[agent-runner] Killing worker for session ${sessionId} (${signal})`,
  );
  try {
    child.kill(signal);
  } catch (err) {
    console.error(
      `[agent-runner] Failed to kill session ${sessionId}:`,
      err instanceof Error ? err.message : err,
    );
  }

  setTimeout(() => {
    if (!child.killed && activeWorkers.get(sessionId) === child) {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
    }
  }, 3_000).unref();

  return true;
}

export function hasActiveAgentWorker(sessionId: number): boolean {
  return activeWorkers.has(sessionId);
}

/** Kill all workers (e.g. on parent SIGTERM). */
export function killAllAgentWorkers(): void {
  for (const sessionId of [...activeWorkers.keys()]) {
    killAgentWorker(sessionId);
  }
}
