import { Type } from "@mariozechner/pi-ai";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import { promises as fs } from "node:fs";
import path from "node:path";

type AnyAgentTool = AgentTool<any, any>;

function validatePath(workingDir: string, filePath: string): string {
  const resolved = path.resolve(workingDir, filePath);
  if (
    !resolved.startsWith(path.resolve(workingDir) + path.sep) &&
    resolved !== path.resolve(workingDir)
  ) {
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

async function listRelativeEntries(
  workingDir: string,
  dirPath: string,
): Promise<string[]> {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  const lines = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(dirPath, entry.name);
      const relativePath = toRelativePath(workingDir, entryPath);

      if (!entry.isDirectory()) {
        return [relativePath];
      }

      const children = await listRelativeEntries(workingDir, entryPath);
      return [`${relativePath}/`, ...children];
    }),
  );

  return lines.flat();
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

const ListDirParams = Type.Object({});

export function createTools(workingDir: string): AnyAgentTool[] {
  const absWorkingDir = path.resolve(workingDir);

  const readFile: AgentTool<typeof ReadFileParams> = {
    name: "read_file",
    label: "Read File",
    description:
      "Read a file's contents using a relative path. Returns file content with line numbers prefixed.",
    parameters: ReadFileParams,
    execute: async (_toolCallId, params) => {
      const filePath = validatePath(absWorkingDir, params.path);
      const raw = await fs.readFile(filePath, "utf-8");
      const lines = raw.split("\n");
      const offset = params.offset ?? 1;
      const limit = params.limit ?? lines.length;
      const sliced = lines.slice(offset - 1, offset - 1 + limit);
      const numbered = sliced
        .map((line, i) => `${offset + i}: ${line}`)
        .join("\n");
      return {
        content: [{ type: "text" as const, text: numbered || "(empty file)" }],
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
      const filePath = validatePath(absWorkingDir, params.path);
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
      const filePath = validatePath(absWorkingDir, params.path);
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

  // todo: ignore the gitignore'd ones
  const listDir: AgentTool<typeof ListDirParams> = {
    name: "ls",
    label: "List Directory",
    description:
      "Recursively list files and directories. Returns workspace-relative entries with a trailing / for directories.",
    parameters: ListDirParams,
    execute: async (_toolCallId) => {
      const lines = await listRelativeEntries(absWorkingDir, absWorkingDir);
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
        details: { entries: lines.length },
      };
    },
  };

  return [readFile, writeFile, editFile, listDir];
}
