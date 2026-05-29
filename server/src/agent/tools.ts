import { Type } from "@earendil-works/pi-ai";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { promises as fs } from "node:fs";
import path from "node:path";

type AnyAgentTool = AgentTool<any, any>;

function isPathInside(parentPath: string, childPath: string): boolean {
  return childPath === parentPath || childPath.startsWith(parentPath + path.sep);
}

async function validatePath(
  workingDir: string,
  filePath: string,
  options: { allowMissing?: boolean } = {},
): Promise<string> {
  const resolvedWorkingDir = path.resolve(workingDir);
  const resolved = path.resolve(resolvedWorkingDir, filePath);
  if (
    !isPathInside(resolvedWorkingDir, resolved)
  ) {
    throw new Error(
      `Access denied: path "${filePath}" is outside the working directory`,
    );
  }

  const realWorkingDir = await fs.realpath(resolvedWorkingDir);
  const relativePath = path.relative(resolvedWorkingDir, resolved);
  const segments = relativePath === "" ? [] : relativePath.split(path.sep);

  let currentPath = realWorkingDir;
  for (const segment of segments) {
    const nextPath = path.join(currentPath, segment);
    try {
      const stats = await fs.lstat(nextPath);
      if (stats.isSymbolicLink()) {
        throw new Error(
          `Access denied: path "${filePath}" contains a symbolic link`,
        );
      }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" || !options.allowMissing) {
        throw error;
      }
    }
    currentPath = nextPath;
  }

  if (!isPathInside(realWorkingDir, currentPath)) {
    throw new Error(
      `Access denied: path "${filePath}" is outside the working directory`,
    );
  }

  return resolved;
}

function toRelativePath(workingDir: string, targetPath: string): string {
  const relative = path.relative(workingDir, targetPath);
  return (relative || ".").split(path.sep).join("/");
}

const ReadFileParams = Type.Object({
  path: Type.String({ description: "Relative file path to read" }),
  offset: Type.Optional(
    Type.Number({
      description: "Line number to start reading from (1-indexed)",
    }),
  ),
  limit: Type.Optional(
    Type.Number({ description: "Maximum number of lines to read" }),
  ),
});

const WriteFileParams = Type.Object({
  path: Type.String({ description: "Relative file path to write" }),
  content: Type.String({ description: "Content to write to the file" }),
});

const EditFileParams = Type.Object({
  path: Type.String({ description: "Relative file path to edit" }),
  old_string: Type.String({ description: "Exact text to find in the file" }),
  new_string: Type.String({
    description: "Text to replace the old_string with",
  }),
  replace_all: Type.Optional(
    Type.Boolean({
      description: "Replace all occurrences instead of just the first",
      default: false,
    }),
  ),
});

const ListDirParams = Type.Object({
  path: Type.Optional(
    Type.String({ description: "Relative directory path to list" }),
  ),
});

export function createTools(workingDir: string): AnyAgentTool[] {
  const absWorkingDir = path.resolve(workingDir);

  const readFile: AgentTool<typeof ReadFileParams> = {
    name: "read_file",
    label: "Read File",
    description:
      "Read a file's contents using a relative path. Returns raw file content; use offset and limit to read specific line ranges.",
    parameters: ReadFileParams,
    execute: async (_toolCallId, params) => {
      const filePath = await validatePath(absWorkingDir, params.path);
      const raw = await fs.readFile(filePath, "utf-8");
      const lines = raw.split("\n");
      const offset = params.offset ?? 1;
      const limit = params.limit ?? lines.length;
      const sliced = lines.slice(offset - 1, offset - 1 + limit);
      const text = sliced.join("\n");
      return {
        content: [
          {
            type: "text" as const,
            text:
              text || (raw === "" ? "(empty file)" : "(no content in requested range)"),
          },
        ],
        details: { path: params.path },
      };
    },
  };

  const writeFile: AgentTool<typeof WriteFileParams> = {
    name: "write_file",
    label: "Write File",
    description:
      "Write content to a file using a relative path, creating it if it doesn't exist. Overwrites existing content.",
    parameters: WriteFileParams,
    execute: async (_toolCallId, params) => {
      const filePath = await validatePath(absWorkingDir, params.path, {
        allowMissing: true,
      });
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, params.content, "utf-8");
      return {
        content: [
          {
            type: "text" as const,
            text: `Wrote ${params.content.length} bytes to ${params.path}`,
          },
        ],
        details: { path: params.path, size: params.content.length },
      };
    },
  };

  const editFile: AgentTool<typeof EditFileParams> = {
    name: "edit_file",
    label: "Edit File",
    description:
      "Edit a file by replacing an exact string match using a relative path. Fails if old_string is not found or found multiple times (use replace_all for multiple).",
    parameters: EditFileParams,
    execute: async (_toolCallId, params) => {
      const filePath = await validatePath(absWorkingDir, params.path);
      const content = await fs.readFile(filePath, "utf-8");
      const count = content.split(params.old_string).length - 1;
      if (count === 0) {
        throw new Error(`old_string not found in ${params.path}`);
      }
      if (count > 1 && !params.replace_all) {
        throw new Error(
          `old_string found ${count} times in ${params.path}; use replace_all: true to replace all occurrences`,
        );
      }
      const newContent = params.replace_all
        ? content.split(params.old_string).join(params.new_string)
        : content.replace(params.old_string, params.new_string);
      await fs.writeFile(filePath, newContent, "utf-8");
      return {
        content: [
          {
            type: "text" as const,
            text: `Edited ${params.path} (${count} replacement${count > 1 ? "s" : ""})`,
          },
        ],
        details: { path: params.path, replacements: count },
      };
    },
  };

  const listDir: AgentTool<typeof ListDirParams> = {
    name: "ls",
    label: "List Directory",
    description:
      "List the direct files and directories inside a relative directory path. Defaults to the working directory. Directories have a trailing /.",
    parameters: ListDirParams,
    execute: async (_toolCallId, params) => {
      const dirPath = await validatePath(absWorkingDir, params.path ?? ".");
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      const lines = entries.map((entry) => {
        const entryPath = path.join(dirPath, entry.name);
        const relativePath = toRelativePath(absWorkingDir, entryPath);
        return entry.isDirectory() ? `${relativePath}/` : relativePath;
      });
      lines.sort((a, b) => {
        const aIsDir = a.endsWith("/");
        const bIsDir = b.endsWith("/");
        if (aIsDir && !bIsDir) return -1;
        if (!aIsDir && bIsDir) return 1;
        return a.localeCompare(b);
      });
      return {
        content: [
          {
            type: "text" as const,
            text: lines.join("\n") || "(empty directory)",
          },
        ],
        details: { path: params.path ?? ".", entries: lines.length },
      };
    },
  };

  return [readFile, writeFile, editFile, listDir];
}
