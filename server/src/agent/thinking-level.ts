import type { ThinkingLevel } from "@earendil-works/pi-agent-core";
import { clampThinkingLevel, getModel } from "@earendil-works/pi-ai";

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
  const raw: ThinkingLevel =
    requested && isThinkingLevel(requested) ? requested : "medium";
  return clampThinkingLevel(model, raw) as ThinkingLevel;
}
