import {
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  boolean,
} from "drizzle-orm/pg-core";

// ==================== PROMPTS ====================

export const prompts = pgTable("prompts", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  title: text().notNull(),
  description: text().notNull(),
  isDefault: boolean().notNull().default(false),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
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
  prompt: text(),
  createdAt: timestamp().notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  batchId: integer().references(() => batches.id),
  opencodeSessionId: text(),
  modelId: text().notNull(),
  providerId: text().notNull(),
  starterTemplate: text("starter_template", {
    enum: ["react-ts-vite-tailwind-v4"],
  })
    .notNull()
    .default("react-ts-vite-tailwind-v4"),
  status: sessionStatusEnum().notNull().default("uninitialized"),
  error: text(),
});
