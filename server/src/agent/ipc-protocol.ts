import { z } from "zod";
import { THINKING_LEVELS } from "./thinking-level.js";

/** Parent → child: kick off one agent turn. */
export const workerStartMessageSchema = z.object({
  type: z.literal("start"),
  sessionId: z.number().int().positive(),
  workingDir: z.string().min(1),
  modelId: z.string().min(1),
  thinkingLevel: z.enum(THINKING_LEVELS),
  systemPrompt: z.string(),
  prompt: z.string().min(1),
});

export type WorkerStartMessage = z.infer<typeof workerStartMessageSchema>;

/** Slim agent events — only what SessionEventManager / SSE need. */
export const workerAgentEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("tool_execution_start"),
    toolName: z.string(),
  }),
  z.object({
    type: z.literal("tool_execution_end"),
    toolName: z.string(),
    isError: z.boolean(),
  }),
  z.object({
    type: z.literal("message_end"),
  }),
  z.object({
    type: z.literal("agent_end"),
    errorMessage: z.string().optional(),
  }),
]);

export type WorkerAgentEvent = z.infer<typeof workerAgentEventSchema>;

export const workerIpcMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("event"),
    sessionId: z.number().int().positive(),
    event: workerAgentEventSchema,
  }),
  z.object({
    type: z.literal("done"),
    sessionId: z.number().int().positive(),
    errorMessage: z.string().optional(),
  }),
  z.object({
    type: z.literal("error"),
    sessionId: z.number().int().positive(),
    message: z.string(),
  }),
]);

export type WorkerIpcMessage = z.infer<typeof workerIpcMessageSchema>;

export function parseWorkerStartMessage(raw: unknown): WorkerStartMessage {
  return workerStartMessageSchema.parse(raw);
}

export function parseWorkerIpcMessage(raw: unknown): WorkerIpcMessage | null {
  const result = workerIpcMessageSchema.safeParse(raw);
  return result.success ? result.data : null;
}
