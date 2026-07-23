# AI UI Comparator

A **Linux** local developer tool for exploring how different AI models build
user interfaces.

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
- Detached session Vite servers are tagged on disk and in `/proc` environ so
  `ai-ui-comparator stop`, API shutdown, and the next boot can reap orphans
  without killing unrelated dev processes on the same port range.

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
untracked processes. Automatic cleanup only stops processes tagged as
comparator session children (via env markers and on-disk records). The Ports
view can also stop a tracked session server or manually terminate an untracked
listener when local development gets messy.

## Platform

**Linux only in v1.** Session child cleanup relies on `/proc/<pid>/environ`.
macOS and Windows are not supported.

Requires `bubblewrap`, `socat`, and `ripgrep` for the agent sandbox (see below).

## Getting Started

### Quick install (Linux)

Prerequisites: Node.js 20+, `pnpm` (or Node with corepack), Docker with Compose, and an OpenRouter API key.

Agent sessions also need OS sandbox tools from `@anthropic-ai/sandbox-runtime`. You do not need to pre-install them for the installer — start the app (`ai-ui-comparator` / `pnpm dev:server`) and the server runs `SandboxManager.checkDependencies()`, which reports anything missing. Typical packages:

| Distro | Packages |
|---|---|
| Ubuntu / Debian | `bubblewrap`, `socat`, `ripgrep` (`apt-get install`) |
| Fedora | `bubblewrap`, `socat`, `ripgrep` (`dnf install`) |
| Arch | `bubblewrap`, `socat`, `ripgrep` (`pacman -S`) |

On Ubuntu 24.04+, if the sandbox still fails after those packages are present, try:

```bash
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
```

`curl | bash` has no interactive stdin, so set the key in the environment:

```bash
OPENROUTER_API_KEY=sk-or-... curl -fsSL https://raw.githubusercontent.com/Ashutoshbind15/ai-ui-comparator/main/install.sh | bash
ai-ui-comparator
```

Non-interactive (`--yes` also requires the key in the environment):

```bash
OPENROUTER_API_KEY=sk-or-... curl -fsSL https://raw.githubusercontent.com/Ashutoshbind15/ai-ui-comparator/main/install.sh | bash -s -- --yes
```

To be prompted for the key instead, download and run the script in a terminal:

```bash
curl -fsSL https://raw.githubusercontent.com/Ashutoshbind15/ai-ui-comparator/main/install.sh -o install.sh
bash install.sh
```

The installer clones the app under `~/.local/share/ai-ui-comparator/app` (XDG data), writes `~/.config/ai-ui-comparator/config.env`, starts Postgres via Docker Compose, and puts `ai-ui-comparator` on your PATH (`~/.local/bin`). Session workdirs go under `~/.cache/ai-ui-comparator/sessions`; child-process records live in `~/.cache/ai-ui-comparator/children`.

| Command | Behavior |
|---|---|
| `ai-ui-comparator` | Start API + web UI, open the browser |
| `ai-ui-comparator stop` | Stop API + UI, session Vite children, and Docker Postgres |
| `ai-ui-comparator status` | Ports, pid, session dev children, Postgres container |

Defaults: API `3000`, web UI `5173`, Postgres host port `5432`. Override in `config.env` (`API_PORT`, `WEB_PORT`, `POSTGRES_HOST_PORT`, `VITE_API_BASE`).

### Contributor / from-source setup

Prerequisites:

- Node.js 20+ and `pnpm`
- Docker, or another local PostgreSQL instance
- An OpenRouter API key

Sandbox OS packages are checked at server startup (same table as quick install).

Create `server/.env`:

```bash
cp server/.env.example server/.env
```

The example uses:

```env
SESSION_WORK_ROOT=/tmp/agent-sessions
DATABASE_URL=postgresql://user:password@localhost:5432/ai-ui-comparator-opencode
OPENROUTER_API_KEY=sk-or-...
API_PORT=3000
WEB_PORT=5173
POSTGRES_HOST_PORT=5432
```

Start PostgreSQL and install dependencies:

```bash
docker compose up -d
pnpm install
pnpm db:push
```

Run the API and UI:

```bash
pnpm dev:all
```

Or from a checkout after writing config: `./scripts/ai-ui-comparator`.

The API defaults to `http://localhost:3000`. The web UI defaults to Vite on `5173`. Set `VITE_API_BASE` when the API is not on port 3000.

## Useful Commands

```bash
pnpm dev:server   # Express API
pnpm dev:client   # React UI
pnpm dev:all      # API and UI together
pnpm typecheck    # TypeScript project references
pnpm fmt          # Format the repo
pnpm db:push      # Push the Drizzle schema
```

## Project Layout

```text
server/      Express API, database access, agent orchestration, dev servers
web-ui/      React UI for requests, runs, previews, and port tools
starters/    Templates copied into isolated session workdirs
```