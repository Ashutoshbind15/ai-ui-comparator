/**
 * Durable tracking for detached session child processes (Vite dev servers).
 *
 * Records live under `dirname(SESSION_WORK_ROOT)/children/` and each child
 * is also tagged in its environment via AI_UI_COMPARATOR_CHILD so orphans can
 * be reaped after a hard kill of the API parent.
 *
 * Automatic cleanup only kills processes verified via disk record + env marker
 * (tier 1) or env marker alone (tier 2). It never sweeps ports blindly.
 */

import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { getWorkspaceRoot } from "./session-paths";

export const CHILD_ENV_MARKER = "AI_UI_COMPARATOR_CHILD";
export const CHILD_KIND_DEV_SERVER = "dev-server";
export const SESSION_ID_ENV = "AI_UI_COMPARATOR_SESSION_ID";

export interface DevServerChildRecord {
  kind: typeof CHILD_KIND_DEV_SERVER;
  sessionId: number;
  pid: number;
  port: number;
  startedAt: string;
}

function getChildrenDir(): string {
  const root = getWorkspaceRoot();
  return path.join(path.dirname(root), "children");
}

function devServerRecordPath(sessionId: number): string {
  return path.join(getChildrenDir(), `dev-server-${sessionId}.json`);
}

function isAlivePid(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function writeDevServerRecord(
  sessionId: number,
  pid: number,
  port: number,
): void {
  const dir = getChildrenDir();
  fs.mkdirSync(dir, { recursive: true });
  const record: DevServerChildRecord = {
    kind: CHILD_KIND_DEV_SERVER,
    sessionId,
    pid,
    port,
    startedAt: new Date().toISOString(),
  };
  fs.writeFileSync(devServerRecordPath(sessionId), JSON.stringify(record));
}

export function clearDevServerRecord(sessionId: number): void {
  try {
    fs.unlinkSync(devServerRecordPath(sessionId));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn(
        `[children] Failed to clear dev-server record for session ${sessionId}:`,
        err,
      );
    }
  }
}

function removeRecordFile(filePath: string): void {
  try {
    fs.unlinkSync(filePath);
  } catch {
    // best effort
  }
}

export function listDevServerRecords(): DevServerChildRecord[] {
  const dir = getChildrenDir();
  if (!fs.existsSync(dir)) return [];

  const records: DevServerChildRecord[] = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.startsWith("dev-server-") || !name.endsWith(".json")) continue;
    const filePath = path.join(dir, name);
    try {
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw) as DevServerChildRecord;
      if (
        parsed?.kind === CHILD_KIND_DEV_SERVER &&
        Number.isInteger(parsed.sessionId) &&
        Number.isInteger(parsed.pid) &&
        Number.isInteger(parsed.port)
      ) {
        records.push(parsed);
      } else {
        removeRecordFile(filePath);
      }
    } catch {
      removeRecordFile(filePath);
    }
  }
  return records;
}

function readProcEnviron(pid: number): string | null {
  try {
    const raw = fs.readFileSync(`/proc/${pid}/environ`);
    return raw.toString("utf8");
  } catch {
    return null;
  }
}

function getProcEnvMap(pid: number): Map<string, string> | null {
  const raw = readProcEnviron(pid);
  if (raw == null) return null;

  const env = new Map<string, string>();
  for (const part of raw.split("\0")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    env.set(part.slice(0, eq), part.slice(eq + 1));
  }
  return env;
}

/** True when the process environ matches our dev-server child marker. */
export function processHasDevServerMarker(
  pid: number,
  sessionId?: number,
): boolean {
  const env = getProcEnvMap(pid);
  if (!env) return false;
  if (env.get(CHILD_ENV_MARKER) !== CHILD_KIND_DEV_SERVER) return false;
  if (sessionId != null && env.get(SESSION_ID_ENV) !== String(sessionId)) {
    return false;
  }
  return true;
}

/** Scan proc environ files for processes tagged with the given child kind. */
export function findPidsByChildMarker(kind: string): number[] {
  const pids: number[] = [];

  let entries: string[];
  try {
    entries = fs.readdirSync("/proc");
  } catch {
    return pids;
  }

  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    const env = getProcEnvMap(pid);
    if (env?.get(CHILD_ENV_MARKER) === kind) {
      pids.push(pid);
    }
  }

  return pids;
}

/** SIGTERM the process group, brief grace, then SIGKILL. */
export async function killProcessGroup(pid: number): Promise<void> {
  if (!Number.isInteger(pid) || pid <= 0) return;

  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      // already dead
    }
  }

  await new Promise((r) => setTimeout(r, 500));

  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // already dead
  }
}

/**
 * Kill a dev server only when its environ proves we spawned it.
 * Returns false when the PID is missing or fails verification (e.g. reuse).
 */
export async function killVerifiedDevServerPid(
  pid: number,
  sessionId?: number,
): Promise<boolean> {
  if (!isAlivePid(pid)) return false;
  if (!processHasDevServerMarker(pid, sessionId)) {
    console.warn(
      `[children] Refusing to kill pid ${pid}` +
        (sessionId != null ? ` for session ${sessionId}` : "") +
        `: missing dev-server marker`,
    );
    return false;
  }

  await killProcessGroup(pid);
  return true;
}

/** Explicit devtools action — not used for automatic orphan cleanup. */
export function terminateProcessOnPort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const fuser = spawn("fuser", ["-k", `${port}/tcp`], { stdio: "ignore" });
    fuser.on("close", () => resolve(true));
    fuser.on("error", () => resolve(false));
    setTimeout(() => resolve(true), 3000);
  });
}

/**
 * Reap orphaned dev servers using disk records (tier 1), then proc env markers
 * (tier 2). Never kills by port alone.
 */
export async function reapOrphanedDevServers(): Promise<void> {
  const seenPids = new Set<number>();

  for (const record of listDevServerRecords()) {
    seenPids.add(record.pid);
    if (isAlivePid(record.pid)) {
      if (processHasDevServerMarker(record.pid, record.sessionId)) {
        console.log(
          `[children] Reaping orphaned dev server (session ${record.sessionId}, pid ${record.pid}, port ${record.port})`,
        );
        await killProcessGroup(record.pid);
      } else {
        console.warn(
          `[children] Dropping stale record for session ${record.sessionId}: pid ${record.pid} is not tagged as our dev server`,
        );
      }
    }
    clearDevServerRecord(record.sessionId);
  }

  for (const pid of findPidsByChildMarker(CHILD_KIND_DEV_SERVER)) {
    if (seenPids.has(pid)) continue;
    if (isAlivePid(pid)) {
      console.log(
        `[children] Reaping orphaned dev server from env marker (pid ${pid})`,
      );
      await killProcessGroup(pid);
    }
  }
}
