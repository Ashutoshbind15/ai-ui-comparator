import type { ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { sessionEventManager } from "../events.js";
import {
  parseWorkerIpcMessage,
  type WorkerStartMessage,
} from "./ipc-protocol.js";

export interface WorkerChildResult {
  exitCode: number | null;
  errorMessage?: string;
}

export interface AttachWorkerChildOptions {
  sessionId: number;
  child: ChildProcess;
  startMessage: WorkerStartMessage;
  timeoutMs: number;
}

function attachStderrLogging(child: ChildProcess, sessionId: number): void {
  if (!child.stderr) return;
  const rl = createInterface({ input: child.stderr, crlfDelay: Infinity });
  rl.on("line", (line) => {
    console.error(`[agent-worker ${sessionId}] ${line}`);
  });
}

/**
 * Wire stdin/stdout/stderr/exit for a spawned agent worker and resolve when
 * the turn completes (done/error IPC), the process exits, or timeout fires.
 */
export function attachWorkerChild(
  opts: AttachWorkerChildOptions,
): Promise<WorkerChildResult> {
  const { sessionId, child, startMessage, timeoutMs } = opts;

  return new Promise<WorkerChildResult>((resolve) => {
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    let sawTerminalMessage = false;

    const finish = (result: WorkerChildResult) => {
      if (settled) return;
      settled = true;
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
      resolve(result);
    };

    attachStderrLogging(child, sessionId);

    if (child.stdout) {
      const rl = createInterface({
        input: child.stdout,
        crlfDelay: Infinity,
      });
      rl.on("line", (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;

        let raw: unknown;
        try {
          raw = JSON.parse(trimmed);
        } catch {
          console.error(
            `[agent-runner] Non-JSON stdout from session ${sessionId}:`,
            trimmed.slice(0, 300),
          );
          return;
        }

        const msg = parseWorkerIpcMessage(raw);
        if (!msg) {
          console.error(
            `[agent-runner] Invalid IPC message from session ${sessionId}:`,
            trimmed.slice(0, 300),
          );
          return;
        }

        if (msg.type === "event") {
          sessionEventManager.pushEvent(sessionId, msg.event);
          return;
        }

        sawTerminalMessage = true;
        if (msg.type === "done") {
          finish({
            exitCode: 0,
            ...(msg.errorMessage ? { errorMessage: msg.errorMessage } : {}),
          });
        } else {
          finish({ exitCode: 1, errorMessage: msg.message });
        }

        // Nudge exit if the worker hangs after sending done/error.
        setTimeout(() => {
          if (!child.killed) child.kill("SIGTERM");
        }, 2_000).unref();
      });
    }

    child.on("error", (err) => {
      const errno = err as NodeJS.ErrnoException;
      const message =
        errno.code === "ENOENT"
          ? `Failed to spawn agent worker (ENOENT): ${err.message}`
          : `Failed to spawn agent worker: ${err.message}`;
      console.error(`[agent-runner] session ${sessionId}:`, message);
      finish({ exitCode: 1, errorMessage: message });
    });

    child.on("exit", (code, signal) => {
      if (settled) return;
      if (sawTerminalMessage) {
        finish({ exitCode: code });
        return;
      }
      const errorMessage = signal
        ? `Agent worker exited from signal ${signal}`
        : code && code !== 0
          ? `Agent worker exited with code ${code}`
          : "Agent worker exited unexpectedly before completion";
      finish({ exitCode: code, errorMessage });
    });

    if (!child.stdin) {
      finish({
        exitCode: 1,
        errorMessage: "Agent worker stdin is not available",
      });
      return;
    }

    child.stdin.write(`${JSON.stringify(startMessage)}\n`);
    child.stdin.end();

    timeout = setTimeout(() => {
      console.error(
        `[agent-runner] Session ${sessionId} worker timed out after ${timeoutMs}ms`,
      );
      if (!child.killed) child.kill("SIGTERM");
      finish({
        exitCode: 1,
        errorMessage: `Agent worker timed out after ${timeoutMs}ms`,
      });
    }, timeoutMs);
    timeout.unref();
  });
}
