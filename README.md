# AI UI Comparator

A local developer tool for exploring how different AI models build user
interfaces.

AI UI Comparator runs the same UI prompt across one or more models, or runs one
model across a set of prompts, then shows the generated apps side by side.

## What It Does

- Run multiple OpenRouter models against the same prompt and compare the UI
  outputs visually.
- Run a single new model against many prompts to get a quick feel for its
  tendencies, strengths, and failure modes.
- Create isolated session workdirs from starter templates so every run gets a
  clean project.
- Stream agent progress while a session is running, including status and tool
  activity.
- Start local Vite dev servers for completed sessions and preview them in
  side-by-side iframes.
- Track and manage the local preview port range so stuck or untracked servers
  are easier to diagnose.

## Why This Exists

Text-only evals miss a lot of what matters for UI work. A model may satisfy the
same prompt with different layout choices, routing assumptions, component
structure, visual density, or interaction detail. This tool gives you a small,
repeatable way to inspect those differences directly in the browser.

Good uses include:

- Trying a new model on an existing prompt library before adopting it.
- Comparing several models on the same product or landing-page prompt.
- Checking whether a model handles single-page and multi-page app scaffolds
  differently.
- Watching an agent run live to understand where it spends time and which files
  it touches.
- Re-running sessions locally when you want the generated code and preview
  server on your machine.

## Architecture

The app has three main pieces:

- `web-ui/` is the React frontend for creating batches, choosing models and
  prompts, watching progress, and viewing previews.
- `server/` is the Express API that creates batches and sessions, prepares
  project directories, runs the agent, streams events, and manages dev servers.
- `starters/` contains the project templates copied into each isolated session
  directory.

PostgreSQL stores batches, sessions, prompts, selected starter templates, model
metadata, and run status. Generated projects live under `SESSION_WORK_ROOT`, not
inside the repo by default.

## Local Harness

The harness is intentionally minimal:

- Agent filesystem tools are scoped to a single session workdir. The read,
  write, edit, and list tools validate paths before touching files.
- Each session gets a deterministic directory under `SESSION_WORK_ROOT`, grouped
  by batch and model metadata.
- Agent lifecycle events are streamed to the UI with server-sent events, so runs
  can be monitored while they are still in progress.
- Completed sessions can launch local Vite servers on managed ports.
- The dev server registry tracks session-owned ports, checks the OS for
  occupied ports, and exposes a port monitor in the UI.

## Starter Templates

Two starters are included for testing different UI generation shapes:

- `react-ts-vite-tailwind-v4` - React, TypeScript, Vite, Tailwind CSS v4, and a
  single-page `src/App.tsx` entry point.
- `react-ts-vite-reactrouter-tailwind-v4` - the same stack with React Router v7,
  shared layout components, and `src/pages/` for multi-page outputs.

The selected starter is stored with each session so a batch can compare model
behavior under the same scaffold, or a model can be exercised across different
prompt and starter combinations.


## Preview And Port Monitoring

After a session completes, the server can start a Vite dev server for that
session's generated project. The UI embeds running sessions as local iframes,
which makes visual comparison fast without leaving the results view.

The server manages ports in the local range `5174-5200`. The Ports view shows
which ports are free, which are owned by sessions, and which are occupied by
untracked processes. It can also stop session dev servers or terminate a process
on a managed port when local development gets messy.

## Getting Started

Prerequisites:

- Node.js and `pnpm`
- Docker, or another local PostgreSQL instance
- An OpenRouter API key

Create `server/.env`:

```bash
cp server/.env.example server/.env
```

The example uses:

```env
SESSION_WORK_ROOT=/tmp/agent-sessions
DATABASE_URL=postgresql://user:password@localhost:5432/ai-ui-comparator-opencode
OPENROUTER_API_KEY=sk-or-...
```

Start PostgreSQL and install dependencies:

```bash
docker compose up -d
pnpm install
pnpm db:push
pnpm db:seed
```

Run the API and UI:

```bash
pnpm dev:all
```

The API runs on `http://localhost:3000`. The web UI is served by Vite.

## Useful Commands

```bash
pnpm dev:server   # Express API
pnpm dev:client   # React UI
pnpm dev:all      # API and UI together
pnpm typecheck    # TypeScript project references
pnpm fmt          # Format the repo
pnpm db:push      # Push the Drizzle schema
pnpm db:seed      # Seed prompt library data
```

## Project Layout

```text
server/      Express API, database access, agent orchestration, dev servers
web-ui/      React UI for requests, runs, previews, and port tools
starters/    Templates copied into isolated session workdirs
```