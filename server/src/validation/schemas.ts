import { z } from "zod";
import { starterTemplates, type StarterTemplateId } from "../starters";
import { PORT_RANGE_END, PORT_RANGE_START } from "../dev-server-registry";
import { THINKING_LEVELS } from "../agent/thinking-level";

const starterKeys = Object.keys(starterTemplates) as StarterTemplateId[];

export const starterTemplateIdSchema = z.enum(
  starterKeys as [StarterTemplateId, ...StarterTemplateId[]],
);

/** Express path params that are positive decimal integers. */
export const positiveIntParam = z
  .string()
  .regex(/^\d+$/)
  .transform((s) => Number.parseInt(s, 10))
  .pipe(z.number().int().positive());

export const batchIdParamsSchema = z.object({ id: positiveIntParam });

export const sessionIdParamsSchema = z.object({ id: positiveIntParam });

export const sessionEventsParamsSchema = z.object({
  sessionId: positiveIntParam,
});

export const thinkingLevelSchema = z.enum(THINKING_LEVELS);

export const modelConfigSchema = z.object({
  providerId: z.string().trim().min(1),
  id: z.string().trim().min(1),
});

const positiveIntValueSchema = z.union([
  z.number().int().positive(),
  z
    .string()
    .regex(/^\d+$/)
    .transform((s) => Number.parseInt(s, 10))
    .pipe(z.number().int().positive()),
]);

const promptIdSchema = positiveIntValueSchema;

export const sessionDefinitionSchema = z.object({
  modelConfig: modelConfigSchema,
  promptId: promptIdSchema,
  starterTemplate: starterTemplateIdSchema,
  thinkingLevel: thinkingLevelSchema.optional(),
});

export const createBatchBodySchema = z.object({
  sessions: z.array(sessionDefinitionSchema).min(1),
});

export const addBatchSessionsBodySchema = z.object({
  sessions: z.array(sessionDefinitionSchema).min(1),
});

export const sessionRunBodySchema = z.object({
  message: z.string().optional(),
});

export const promptLibUpsertBodySchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().trim().min(1, "Description is required"),
});

export const promptLibPromptIdParamsSchema = z.object({
  promptId: positiveIntParam,
});

export const promptLibLibraryIdParamsSchema = z.object({
  libraryId: positiveIntParam,
});

export const managedPortParamsSchema = z.object({
  port: z
    .string()
    .regex(/^\d+$/)
    .transform((s) => Number.parseInt(s, 10))
    .pipe(z.number().int().min(PORT_RANGE_START).max(PORT_RANGE_END)),
});
