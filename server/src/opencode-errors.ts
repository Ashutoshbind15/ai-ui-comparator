import type { OpencodeClient } from "@opencode-ai/sdk";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeMessageText(value: string): string {
  const trimmed = value.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed === "string") {
      return parsed;
    }
  } catch {
    // Not JSON-encoded text; keep the original string.
  }
  return trimmed;
}

export function getOpencodeErrorMessage(error: unknown): string {
  if (typeof error === "string") {
    return normalizeMessageText(error);
  }

  if (!isRecord(error)) {
    return "Unknown error";
  }

  const topLevelMessage =
    typeof error.message === "string"
      ? normalizeMessageText(error.message)
      : null;
  const nestedData = isRecord(error.data) ? error.data : null;
  const nestedMessage =
    nestedData && typeof nestedData.message === "string"
      ? normalizeMessageText(nestedData.message)
      : null;
  const name = typeof error.name === "string" ? error.name : null;

  if (nestedMessage && name) {
    return `${name}: ${nestedMessage}`;
  }
  if (nestedMessage) {
    return nestedMessage;
  }
  if (topLevelMessage && name) {
    return `${name}: ${topLevelMessage}`;
  }
  if (topLevelMessage) {
    return topLevelMessage;
  }
  if (name) {
    return name;
  }

  return "Unknown error";
}

export async function getLatestAssistantMessageError(
  client: OpencodeClient,
  opencodeSessionId: string,
  directory?: string,
): Promise<string | null> {
  const response = await client.session.messages({
    path: {
      id: opencodeSessionId,
    },
    query: {
      ...(directory ? { directory } : {}),
      limit: 200,
    },
  });

  if (response.error) {
    throw new Error(
      `Failed to inspect session messages: ${getOpencodeErrorMessage(response.error)}`,
    );
  }

  const messages = response.data ?? [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message) {
      continue;
    }
    if (message.info.role !== "assistant" || !message.info.error) {
      continue;
    }
    return getOpencodeErrorMessage(message.info.error);
  }

  return null;
}
