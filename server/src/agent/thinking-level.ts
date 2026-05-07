import type { ThinkingLevel } from "@mariozechner/pi-agent-core";
import { getModel, supportsXhigh } from "@mariozechner/pi-ai";

const OPENROUTER = "openrouter" as const;

export const THINKING_LEVELS = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
] as const satisfies readonly ThinkingLevel[];

export function isThinkingLevel(value: string): value is ThinkingLevel {
  return (THINKING_LEVELS as readonly string[]).includes(value);
}

/**
 * Normalize user-requested thinking level for an OpenRouter model id.
 * Non-reasoning models always get "off". Unsupported xhigh clamps to "high".
 */
export function resolveThinkingLevelForOpenRouterModel(
  modelId: string,
  requested?: string,
): ThinkingLevel {
  const model = getModel(OPENROUTER, modelId as never);
  if (!model?.reasoning) {
    return "off";
  }

  const raw: ThinkingLevel =
    requested && isThinkingLevel(requested) ? requested : "medium";
  if (raw === "off") {
    return "off";
  }
  if (raw === "xhigh" && !supportsXhigh(model)) {
    return "high";
  }
  return raw;
}
