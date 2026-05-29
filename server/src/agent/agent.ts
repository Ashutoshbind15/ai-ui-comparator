import { Agent, type ThinkingLevel } from "@earendil-works/pi-agent-core";
import { getModel } from "@earendil-works/pi-ai";
import { createTools } from "./tools.js";

export const DEFAULT_MODEL_ID = "openai/gpt-5";

export const DEFAULT_SYSTEM_PROMPT =
  "You are a UI builder agent. Code according to the given code directory, and the available files";

export interface CreateAgentOptions {
  /** Absolute path to the directory the agent is allowed to read/write in. */
  workingDir: string;
  /** Openrouter model id (e.g. "openai/gpt-5"). Defaults to {@link DEFAULT_MODEL_ID}. */
  modelId?: string;
  /** Reasoning effort for models that support it. */
  thinkingLevel?: ThinkingLevel;
  /** Optional system prompt override. */
  systemPrompt?: string;
}

/**
 * Build a fresh agent bound to a specific working directory.
 *
 * The returned agent has the local filesystem tools installed and is
 * configured against openrouter. Callers drive it with `agent.prompt(...)`
 * and subscribe to lifecycle events via `agent.subscribe(...)`.
 */
export function createAgent({
  workingDir,
  modelId = DEFAULT_MODEL_ID,
  thinkingLevel = "medium",
  systemPrompt = DEFAULT_SYSTEM_PROMPT,
}: CreateAgentOptions): Agent {
  // Model ids come from user input (DB rows, API callers). The `getModel`
  // overload is typed against a literal model registry, so cast to bypass
  // the compile-time narrowing while keeping the runtime lookup intact.
  const model = getModel("openrouter", modelId as never);

  return new Agent({
    initialState: {
      model,
      thinkingLevel,
      systemPrompt,
      tools: createTools(workingDir),
    },
  });
}
