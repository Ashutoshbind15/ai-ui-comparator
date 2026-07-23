/**
 * Unified dev-server registry.
 *
 * Owns **all** runtime state for dev servers: port claims, child processes,
 * and lifecycle status.  A single `Map<sessionId, RuntimeEntry>` is the sole
 * source of truth -- there are no separate port or process maps.
 *
 * Detached Vite children are also tracked on disk and via environment markers
 * so the CLI and the next API boot can reap orphans after a crash.
 *
 * Port allocation and process spawning are combined into one atomic operation
 * behind a global async mutex so concurrent batch-runs can never hand out the
 * same port or double-start a session.
 *
 * Every child-process callback is stamped with a monotonic *generation*
 * counter.  If a callback fires after the session has been stopped and
 * restarted, the generation will no longer match and the callback becomes a
 * no-op.  This prevents the "old close event wipes new entry" bug.
 */

import net from "net";
import fs from "fs";
import { spawn, type ChildProcess } from "child_process";
import { Mutex } from "async-mutex";
import { assertInsideWorkspaceRoot } from "./session-paths";
import {
  CHILD_ENV_MARKER,
  CHILD_KIND_DEV_SERVER,
  SESSION_ID_ENV,
  clearDevServerRecord,
  killVerifiedDevServerPid,
  reapOrphanedDevServers,
  writeDevServerRecord,
} from "./child-process-tracker";

export { terminateProcessOnPort } from "./child-process-tracker";

// ── Constants ────────────────────────────────────────────────────────────────

export const PORT_RANGE_START = 5174;
export const PORT_RANGE_END = 5200;

/** Patterns in Vite stderr that indicate an unrecoverable startup failure. */
const FATAL_STDERR_PATTERNS = [
  /port\s.+\sis already in use/i,
  /EADDRINUSE/,
  /EACCES/,
  /Cannot find module/,
];

// ── Types ────────────────────────────────────────────────────────────────────

export type DevServerStatus = "stopped" | "starting" | "running";

interface RuntimeEntry {
  port: number;
  child: ChildProcess;
  status: "starting" | "running";
  /** Monotonic token -- callbacks only mutate state when this matches. */
  generation: number;
}

// ── Module state ─────────────────────────────────────────────────────────────

const registry = new Map<number, RuntimeEntry>();
let nextGeneration = 0;
const mutex = new Mutex();

// ── Internal helpers ─────────────────────────────────────────────────────────

/** Try to bind to `host:port` -- returns true when that interface is free. */
function canBind(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, host);
  });
}

/**
 * True when nothing is listening on loopback for this TCP port. Vite binds on
 * `127.0.0.1`; probing `localhost` matches allocation and `GET /ports/available`.
 */
export async function isPortFreeOnOS(port: number): Promise<boolean> {
  return await canBind("localhost", port);
}

/** Find the first port in the range that is unclaimed AND free on the OS. */
async function findFreePort(): Promise<number | null> {
  const claimed = new Set<number>();
  for (const entry of registry.values()) {
    claimed.add(entry.port);
  }

  for (let port = PORT_RANGE_START; port <= PORT_RANGE_END; port++) {
    if (claimed.has(port)) continue;
    if (!(await isPortFreeOnOS(port))) continue;
    return port;
  }
  return null;
}

/**
 * Spawn the Vite dev server and wait for it to confirm startup.
 *
 * Returns a promise that resolves with `{ success: true }` when Vite prints
 * its "Local:" line on the expected port, or `{ success: false, error }` on
 * any failure (fatal stderr, early exit, timeout).
 *
 * Every event callback is guarded by `gen` -- if the entry has been replaced
 * or removed since this spawn, the callback is a no-op.
 */
function spawnAndAwaitReady(
  sessionId: number,
  directory: string,
  port: number,
  gen: number,
): Promise<{ success: boolean; error?: string }> {
  return new Promise((resolve) => {
    let resolved = false;

    const succeed = () => {
      if (resolved) return;
      if (!isCurrentGeneration(sessionId, gen)) return;
      resolved = true;
      const entry = registry.get(sessionId);
      if (entry) entry.status = "running";
      resolve({ success: true });
    };

    const fail = async (reason: string) => {
      if (resolved) return;
      resolved = true;
      // Only clean up if we are still the current generation.
      if (isCurrentGeneration(sessionId, gen)) {
        const pid = registry.get(sessionId)?.child?.pid;
        registry.delete(sessionId);
        clearDevServerRecord(sessionId);
        if (pid) {
          await killVerifiedDevServerPid(pid, sessionId);
        }
      }
      resolve({ success: false, error: reason });
    };

    let child: ChildProcess;
    try {
      child = spawn(
        "pnpm",
        ["dev", "--port", port.toString(), "--strictPort"],
        {
          cwd: directory,
          stdio: ["ignore", "pipe", "pipe"],
          detached: true,
          env: {
            ...process.env,
            [CHILD_ENV_MARKER]: CHILD_KIND_DEV_SERVER,
            [SESSION_ID_ENV]: String(sessionId),
          },
        },
      );
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "Unknown spawn error";
      void fail(msg);
      return;
    }

    // Register the entry immediately so status queries see "starting".
    registry.set(sessionId, {
      port,
      child,
      status: "starting",
      generation: gen,
    });

    if (child.pid != null) {
      writeDevServerRecord(sessionId, child.pid, port);
    }

    // ── stdout: detect Vite's "Local:" ready line ──

    let stdoutBuffer = "";

    child.stdout?.on("data", (data: Buffer) => {
      const chunk = data.toString();
      stdoutBuffer += chunk;
      console.log(`[Session ${sessionId}] stdout:`, chunk);

      // Strip ANSI escape codes that Vite may emit even through pnpm.
      const clean = stdoutBuffer.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "");

      const localMatch = clean.match(
        /Local:?\s+https?:\/\/[^:\s]+:(\d+)/,
      );
      if (localMatch) {
        const actualPort = Number(localMatch[1]);
        if (actualPort === port) {
          succeed();
        } else {
          void fail(
            `Port mismatch: allocated ${port} but Vite bound to ${actualPort}`,
          );
        }
      }
    });

    // ── stderr: detect fatal Vite errors ──

    child.stderr?.on("data", (data: Buffer) => {
      const output = data.toString();
      console.error(`[Session ${sessionId}] stderr:`, output);

      if (FATAL_STDERR_PATTERNS.some((re) => re.test(output))) {
        void fail(`Dev server fatal error: ${output.trim()}`);
      }
    });

    // ── process error (e.g. ENOENT for pnpm) ──

    child.on("error", (error) => {
      console.error(`[Session ${sessionId}] Process error:`, error);
      void fail(error.message);
    });

    // ── process exit ──

    child.on("close", (code) => {
      console.log(`[Session ${sessionId}] Process exited with code ${code}`);

      if (!resolved) {
        // Exited before we confirmed startup -- always a failure.
        void fail(`Process exited with code ${code} before confirming startup`);
        return;
      }

      // Process died after a successful startup (runtime crash).
      // Only clean up if this is still the current generation.
      if (isCurrentGeneration(sessionId, gen)) {
        console.log(
          `[Session ${sessionId}] Dev server crashed (gen ${gen}) -- cleaning up`,
        );
        registry.delete(sessionId);
        clearDevServerRecord(sessionId);
      }
    });

    // ── Timeout fallback ──

    setTimeout(() => {
      if (resolved) return;

      const entry = registry.get(sessionId);
      const isAlive =
        entry?.child?.pid != null && entry.child.exitCode === null;

      if (isAlive && isCurrentGeneration(sessionId, gen)) {
        succeed();
      } else {
        void fail("Dev server did not confirm startup within 10 seconds");
      }
    }, 10_000);
  });
}

function isCurrentGeneration(sessionId: number, gen: number): boolean {
  const entry = registry.get(sessionId);
  return entry != null && entry.generation === gen;
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Allocate a port and start a Vite dev server for `sessionId`.
 *
 * The entire allocate-and-spawn sequence runs inside a global mutex so
 * concurrent calls (e.g. a batch of 5 sessions all completing at once)
 * never hand out the same port.
 *
 * If the session already has a running or starting server, the current
 * port/status is returned without re-spawning.
 */
export async function startDevServer(
  sessionId: number,
  directory: string,
): Promise<{ success: boolean; port?: number; error?: string }> {
  return mutex.runExclusive(async () => {
    // ── Idempotent: reuse an existing live entry ──
    const existing = registry.get(sessionId);
    if (existing) {
      const isAlive =
        existing.child?.pid != null && existing.child.exitCode === null;
      if (isAlive) {
        return { success: true, port: existing.port };
      }
      // Stale entry (process already dead) -- discard it.
      registry.delete(sessionId);
      clearDevServerRecord(sessionId);
    }

    // ── Validate directory ──
    assertInsideWorkspaceRoot(directory);
    if (!fs.existsSync(directory)) {
      return { success: false, error: `Directory not found: ${directory}` };
    }

    // ── Allocate port ──
    const port = await findFreePort();
    if (!port) {
      return { success: false, error: "No available port in range" };
    }

    // ── Spawn with a fresh generation ──
    const gen = ++nextGeneration;
    const result = await spawnAndAwaitReady(sessionId, directory, port, gen);

    if (result.success) {
      return { success: true, port };
    }
    return { success: false, error: result.error };
  });
}

/**
 * Stop the dev server for `sessionId`.
 *
 * Stops the verified process group and cleans up the registry entry and disk
 * record. Safe to call even if no server is running (returns `true`).
 */
export async function stopDevServer(sessionId: number): Promise<boolean> {
  const entry = registry.get(sessionId);

  // Remove from registry first so any late callbacks from the dying process
  // see a generation mismatch and become no-ops.
  if (entry) {
    registry.delete(sessionId);
  }

  clearDevServerRecord(sessionId);

  if (entry?.child?.pid) {
    console.log(
      `[Session ${sessionId}] Stopping tracked process group (PID: ${entry.child.pid})`,
    );
    await killVerifiedDevServerPid(entry.child.pid, sessionId);
  }

  return true;
}

/** Stop every in-memory dev server (graceful API shutdown). */
export async function stopAllDevServers(): Promise<void> {
  const sessionIds = Array.from(registry.keys());
  for (const sessionId of sessionIds) {
    await stopDevServer(sessionId);
  }
}

/** Reap orphaned session Vite children from disk records and env markers. */
export async function reapOrphanedSessionDevServers(): Promise<void> {
  await reapOrphanedDevServers();
}

// ── Read-only queries ────────────────────────────────────────────────────────

/** Status of a session's dev server (defaults to "stopped"). */
export function getDevServerStatus(sessionId: number): DevServerStatus {
  return registry.get(sessionId)?.status ?? "stopped";
}

/** Port assigned to a session, or null if none. */
export function getSessionPort(sessionId: number): number | null {
  return registry.get(sessionId)?.port ?? null;
}

/** Session IDs with a running or starting dev server. */
export function getActiveSessionIds(): number[] {
  return Array.from(registry.keys());
}

/** Reverse lookup: which session owns this port? */
export function getSessionIdForPort(port: number): number | null {
  for (const [sessionId, entry] of registry) {
    if (entry.port === port) return sessionId;
  }
  return null;
}

/**
 * Port-status snapshot combining in-memory claims with OS probing.
 * Used by `GET /ports/available`.
 */
export async function getPortSnapshot(): Promise<{
  available: number[];
  used: number[];
  total: number;
}> {
  const claimed = new Set<number>();
  for (const entry of registry.values()) {
    claimed.add(entry.port);
  }

  const available: number[] = [];
  const used: number[] = [];

  for (let port = PORT_RANGE_START; port <= PORT_RANGE_END; port++) {
    const free = await isPortFreeOnOS(port);
    if (claimed.has(port) || !free) {
      used.push(port);
    } else {
      available.push(port);
    }
  }

  return { available, used, total: available.length + used.length };
}
