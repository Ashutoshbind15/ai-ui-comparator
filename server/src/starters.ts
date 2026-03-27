import path from "path";
import { fileURLToPath } from "url";

/** Repo-root `starters/` — must not depend on `process.cwd()` (server often runs from `server/`). */
const startersRoot = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "starters",
);

export type StarterSetupConfig = {
  cleanupPaths?: string[];
  installCommand: string;
  installArgs: string[];
};

export enum StarterTemplateId {
  ReactTsViteTailwindV4 = "react-ts-vite-tailwind-v4",
}

export type StarterTemplateDefinition = {
  id: StarterTemplateId;
  name: string;
  description: string;
  templatePath: string;
  prompt?: string;
  setup: StarterSetupConfig;
  /** Optional JSON-shaped key/value map (values are untyped for flexibility). */
  metadata?: Record<string, unknown>;
};

export const starterTemplates: Record<
  StarterTemplateId,
  StarterTemplateDefinition
> = {
  "react-ts-vite-tailwind-v4": {
    id: StarterTemplateId.ReactTsViteTailwindV4,
    name: "React + TypeScript + Vite + Tailwind v4",
    description:
      "Single-page React app scaffold with Vite, TypeScript, Tailwind CSS v4, and pnpm.",
    templatePath: path.join(startersRoot, "react-ts-vite-tailwind-v4"),
    prompt: `You are working inside a React + TypeScript + Vite + Tailwind CSS v4 starter.
      Work within permissions, Edit the code in src/App.tsx when asked for a landing page.`,
    setup: {
      cleanupPaths: ["node_modules"],
      installCommand: "pnpm",
      installArgs: ["install", "--frozen-lockfile"],
    },
    metadata: {
      packageManager: "pnpm",
      framework: "react",
      bundler: "vite",
      language: "typescript",
      styling: "tailwindcss-v4",
      entrypoints: ["src/main.tsx", "src/App.tsx", "src/index.css"],
    },
  },
};

export const isStarterTemplateId = (
  templateId: string,
): templateId is StarterTemplateId => templateId in starterTemplates;

export const parseStarterTemplateId = (value: unknown): StarterTemplateId => {
  if (typeof value !== "string" || !isStarterTemplateId(value)) {
    throw new Error("Invalid starter template");
  }

  return value;
};

export const getStarterTemplate = (
  templateId: StarterTemplateId,
): StarterTemplateDefinition => starterTemplates[templateId];

export const listStarterTemplates = (): StarterTemplateDefinition[] => {
  return Object.values(starterTemplates);
};

export const getStarterSystemPrompt = (
  templateId: StarterTemplateId,
): string | undefined => getStarterTemplate(templateId).prompt;

export const toPublicStarterTemplate = (
  starter: StarterTemplateDefinition,
) => ({
  id: starter.id,
  name: starter.name,
  description: starter.description,
  ...(starter.metadata !== undefined ? { metadata: starter.metadata } : {}),
});
