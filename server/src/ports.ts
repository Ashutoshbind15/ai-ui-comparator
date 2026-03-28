import net from "net";

export const PORT_RANGE_START = 5174;
export const PORT_RANGE_END = 5200;

/** In-memory port assignments: sessionId → port. */
const sessionPorts = new Map<number, number>();

// ── Async mutex so concurrent findAndReservePort calls are serialised ──

let allocating = false;
const waitQueue: (() => void)[] = [];

async function withPortLock<T>(fn: () => Promise<T>): Promise<T> {
  while (allocating) {
    await new Promise<void>((resolve) => waitQueue.push(resolve));
  }
  allocating = true;
  try {
    return await fn();
  } finally {
    allocating = false;
    const next = waitQueue.shift();
    if (next) next();
  }
}

// ── OS-level port probe ──

/** Try to bind to a port — returns true when the port is genuinely free. */
function isPortFreeOnOS(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, "0.0.0.0");
  });
}

// ── Public API ──

/**
 * Find the first port in the range that is:
 *   1. not claimed by another session in memory, AND
 *   2. actually free on the OS
 * then record it in the in-memory map.
 *
 * Serialised via an async mutex so concurrent batch-run calls never hand out
 * the same port.
 */
export async function findAndReservePort(
  sessionId: number,
): Promise<number | null> {
  return withPortLock(async () => {
    const claimed = new Set(sessionPorts.values());

    for (let port = PORT_RANGE_START; port <= PORT_RANGE_END; port++) {
      if (claimed.has(port)) continue;
      if (!(await isPortFreeOnOS(port))) continue;

      sessionPorts.set(sessionId, port);
      return port;
    }

    return null;
  });
}

/** Clear the port claim for a session. */
export function releasePort(sessionId: number): void {
  sessionPorts.delete(sessionId);
}

/** Look up the port currently assigned to a session (null if none). */
export function getSessionPort(sessionId: number): number | null {
  return sessionPorts.get(sessionId) ?? null;
}

/**
 * Build a truthful port-status report that combines in-memory claims with
 * OS probing.  Used by the GET /ports/available endpoint.
 */
export async function getPortStatus(): Promise<{
  available: number[];
  used: number[];
  total: number;
}> {
  const claimed = new Set(sessionPorts.values());
  const available: number[] = [];
  const used: number[] = [];

  for (let port = PORT_RANGE_START; port <= PORT_RANGE_END; port++) {
    if (claimed.has(port)) {
      used.push(port);
      continue;
    }
    if (await isPortFreeOnOS(port)) {
      available.push(port);
    } else {
      used.push(port);
    }
  }

  return { available, used, total: available.length + used.length };
}

/** Reverse lookup: given a port, return the sessionId that owns it (or null). */
export function getSessionIdForPort(port: number): number | null {
  for (const [sessionId, p] of sessionPorts) {
    if (p === port) return sessionId;
  }
  return null;
}
