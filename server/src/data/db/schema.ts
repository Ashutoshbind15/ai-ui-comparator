import { integer, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// ==================== PROMPTS ====================

export const prompts = pgTable("prompts", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  title: text().notNull(),
  description: text().notNull(),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
});

/** Single-user library: which canonical prompts appear in the UI. */
export const promptLib = pgTable("prompt_lib", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  promptId: integer()
    .notNull()
    .references(() => prompts.id)
    .unique(),
  createdAt: timestamp().notNull().defaultNow(),
});

// ==================== SESSIONS & BATCHES ====================

export const sessionStatusEnum = pgEnum("session_status", [
  "uninitialized",
  "setup_pending",
  "setup_failed",
  "ready",
  "prompting",
  "completed",
  "failed",
]);

export const batches = pgTable("batches", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text(),
  createdAt: timestamp().notNull().defaultNow(),
});

export const agentInputSets = pgTable("agent_input_sets", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  promptId: integer()
    .notNull()
    .references(() => prompts.id),
  starterTemplate: text("starter_template", {
    enum: [
      "react-ts-vite-tailwind-v4",
      "react-ts-vite-reactrouter-tailwind-v4",
    ],
  })
    .notNull()
    .default("react-ts-vite-tailwind-v4"),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  batchId: integer().references(() => batches.id),
  agentInputSetId: integer("agent_input_set_id")
    .notNull()
    .references(() => agentInputSets.id),
  opencodeSessionId: text(),
  modelId: text().notNull(),
  providerId: text().notNull(),
  /** Reasoning effort for models that support it; "off" otherwise. */
  thinkingLevel: text().notNull().default("medium"),
  status: sessionStatusEnum().notNull().default("uninitialized"),
  error: text(),
});
