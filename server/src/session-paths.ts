import fs from "fs";
import path from "path";

const WORK_ROOT_ENV = "SESSION_WORK_ROOT";

let cachedRoot: string | null = null;

/**
 * Required workspace root for all session project directories.
 * Resolved once; absolute path.
 */
export function getWorkspaceRoot(): string {
  if (cachedRoot) return cachedRoot;
  const raw = process.env[WORK_ROOT_ENV];
  if (!raw?.trim()) {
    throw new Error(
      `${WORK_ROOT_ENV} must be set to the absolute workspace root for session directories`,
    );
  }
  cachedRoot = path.resolve(raw.trim());
  return cachedRoot;
}

/**
 * Validates env and prepares the workspace root. Call once at process startup before serving.
 */
export function validateSessionWorkRootAtStartup(): void {
  const root = getWorkspaceRoot();
  if (!path.isAbsolute(root)) {
    throw new Error(
      `${WORK_ROOT_ENV} must resolve to an absolute path, got: ${root}`,
    );
  }
  fs.mkdirSync(root, { recursive: true });
  console.log(`[sessions] SESSION_WORK_ROOT=${root}`);
}

/** Filesystem-safe slug for a batch folder name. */
export function slugifyBatchName(
  name: string | null | undefined,
  batchId: number,
): string {
  const fromName = (name ?? "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (fromName.length > 0) return fromName;
  return `batch-${batchId}`;
}

/** Single path segment: safe for directory names (provider / model ids). */
export function sanitizePathSegment(segment: string): string {
  const s = segment
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  const trimmed = s.slice(0, 120);
  if (trimmed.length === 0 || trimmed === "." || trimmed === "..") {
    return "model";
  }
  return trimmed;
}

export type SessionPathParts = {
  sessionId: number;
  batchId: number | null;
  batchName: string | null;
  providerId: string;
  modelId: string;
};

/**
 * Path relative to SESSION_WORK_ROOT, no leading separator.
 * Deterministic from batch + session metadata (includes sessionId for uniqueness).
 */
export function buildSessionRelativePath(parts: SessionPathParts): string {
  const batchSlug =
    parts.batchId != null
      ? slugifyBatchName(parts.batchName, parts.batchId)
      : `unassigned-${parts.sessionId}`;
  const prov = sanitizePathSegment(parts.providerId);
  const mod = sanitizePathSegment(parts.modelId);
  const dirName = `${prov}-${mod}-${parts.sessionId}`;
  return path.join(batchSlug, dirName);
}

export function resolveSessionAbsolutePath(parts: SessionPathParts): string {
  const rel = buildSessionRelativePath(parts);
  const root = getWorkspaceRoot();
  const abs = path.resolve(path.join(root, rel));
  assertInsideWorkspaceRoot(abs);
  return abs;
}

/** Same path rules as `resolveSessionAbsolutePath` for rows joined with `batchName`. */
export function resolveSessionPathForDbSession(session: {
  id: number;
  batchId: number | null;
  batchName: string | null;
  providerId: string;
  modelId: string;
}): string {
  return resolveSessionAbsolutePath({
    sessionId: session.id,
    batchId: session.batchId,
    batchName: session.batchName,
    providerId: session.providerId,
    modelId: session.modelId,
  });
}

/**
 * Ensures `absolutePath` is non-empty, normalized, and contained in the workspace root (no traversal).
 */
export function assertInsideWorkspaceRoot(absolutePath: string): void {
  if (!absolutePath?.trim()) {
    throw new Error("Refusing empty path");
  }
  const root = path.resolve(getWorkspaceRoot());
  const resolved = path.resolve(absolutePath);
  const rel = path.relative(root, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path escapes workspace root: ${absolutePath}`);
  }
}

/**
 * Parent directory of a session project dir (the batch folder), only if it stays under the workspace root.
 */
export function getBatchRootFromSessionPath(
  sessionAbsolutePath: string,
): string | null {
  assertInsideWorkspaceRoot(sessionAbsolutePath);
  const parent = path.dirname(path.resolve(sessionAbsolutePath));
  const root = path.resolve(getWorkspaceRoot());
  if (parent === root) return null;
  assertInsideWorkspaceRoot(parent);
  return parent;
}
