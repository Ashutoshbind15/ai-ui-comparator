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
  ReactTsViteReactrouterTailwindV4 = "react-ts-vite-reactrouter-tailwind-v4",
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
  "react-ts-vite-reactrouter-tailwind-v4": {
    id: StarterTemplateId.ReactTsViteReactrouterTailwindV4,
    name: "React + TypeScript + Vite + React Router + Tailwind v4",
    description:
      "React app with Vite, TypeScript, Tailwind CSS v4, React Router v7 (package react-router), layout shell, and pnpm.",
    templatePath: path.join(
      startersRoot,
      "react-ts-vite-reactrouter-tailwind-v4",
    ),
    prompt: `You are working inside a React + TypeScript + Vite + Tailwind CSS v4 starter that uses React Router v7 (import from "react-router").
Routing lives in src/main.tsx: BrowserRouter, Routes, and Route elements. Shared chrome uses src/components/layout/Layout.tsx (Outlet for nested routes) and src/components/layout/Navbar.tsx.
The home route "/" renders src/pages/App.tsx. Add new pages under src/pages/ and register Route entries in src/main.tsx. Prefer editing existing files over replacing the whole scaffold.`,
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
      routing: "react-router-v7",
      entrypoints: [
        "src/main.tsx",
        "src/pages/App.tsx",
        "src/components/layout/Layout.tsx",
        "src/components/layout/Navbar.tsx",
        "src/index.css",
      ],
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
