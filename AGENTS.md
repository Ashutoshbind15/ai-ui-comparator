# AI UI Comparator - Architecture Guide for LLMs

## Purpose

This project compares AI coding agents by running the same prompt across multiple LLM providers/models and displaying their generated UI side-by-side. Users can visually compare how different models (Claude, GPT, etc.) implement the same frontend task.

## High-Level Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│    web-ui/      │────▶│    server/      │────▶│   pi-agent      │
│  React Frontend │     │  Express API    │     │  (AI Agent)     │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                               │
                               ▼
                        ┌─────────────────┐
                        │   PostgreSQL    │
                        │   (sessions,    │
                        │    batches)     │
                        └─────────────────┘
```

## Execution Modes

### 1. Local Server Mode (`server/`)

The primary execution mode. Runs pi-agent sessions directly on the host machine.

**Flow:**

1. API receives batch request with model configs + prompt
2. Creates batch record in DB
3. For each model: creates session, sets up project directory from template
4. Runs `@earendil-works/pi-agent-core` to execute the AI agent against the codebase
5. Spawns `pnpm dev` servers on assigned ports
6. Frontend iframes display each model's output side-by-side

**Key files:**

- `server/src/index.ts` - Express API, batch/session endpoints
- `server/src/utils.ts` - Project setup, dev server lifecycle
- `server/src/data/access/index.ts` - Database operations
- `server/tmp/` - Generated project directories (gitignored)

## Database Schema

```
batches (1) ──▶ (N) sessions
```

### Tables

**batches** - Groups of comparison runs

- `id`, `name`, `createdAt`

**sessions** - Individual model execution

- `id`, `batchId`, `modelId`, `providerId`
- `status`: uninitialized → setup_pending → ready → prompting → completed/failed
- `thinkingLevel`, `starterTemplate`, `agentInputSetId`

## API Endpoints

### Batch Management

- `POST /batches` - Create batch with model configs and prompt
- `GET /batches` - List all batches
- `GET /batches/:id` - Get batch details with sessions

### Session Management

- `GET /sessions/:id` - Get session details
- `POST /sessions/:id/run` - Execute session (setup + prompt + dev server)
- `POST /sessions/:id/start-dev` - Start dev server only
- `POST /sessions/:id/stop-dev` - Stop dev server

### Utilities

- `GET /modelconfigs` - List available models from OpenRouter
- `GET /ports/available` - Port allocation status

## Key Concepts

### Platform

Linux only in v1. Session child verification uses `/proc/<pid>/environ` (see
`server/src/child-process-tracker.ts`). The CLI script mirrors the same logic.

### Port Management

Sessions are assigned ports from a pool (`5174-5200`). The server tracks:

- Which ports are in use
- Which session owns each port
- Dev server PIDs via in-memory registry, on-disk JSON under
  `dirname(SESSION_WORK_ROOT)/children/`, and env markers
  (`AI_UI_COMPARATOR_CHILD=dev-server`)

Automatic cleanup kills only verified tagged children (disk record + env marker,
then env marker scan). It does not sweep ports blindly. Orphans are reaped on API
startup, graceful shutdown, and `ai-ui-comparator stop`.

### Session Lifecycle

```
uninitialized ─▶ setup_pending ─▶ ready ─▶ prompting ─▶ completed
                      │                        │
                      ▼                        ▼
                 setup_failed                failed
```

### Dev Server Lifecycle

```
stopped ─▶ starting ─▶ running
               │
               ▼
             error
```

## Starter Templates

Starter templates live in `starters/` and are configured through the server-side
registry in `server/src/starters.ts`. Currently:

- `react-ts-vite-tailwind-v4/` - React + TypeScript + Vite + Tailwind CSS v4
- `react-ts-vite-reactrouter-tailwind-v4/` - Same stack plus React Router v7 (layout + `src/pages/`)

Each starter can define setup behavior and internal prompt metadata that the
server applies during directory setup and agent prompting.

## Environment Variables

```bash
# Required
DATABASE_URL=           # PostgreSQL connection string
```

## Docker Services

```yaml
postgres: # Database (port 5432)
```

## Frontend (`web-ui/`)

React app with:

- Batch creation UI (select models, enter prompt)
- Side-by-side iframe comparison view
- Session status monitoring
- Dev server controls

## Common Tasks

### Add a new model provider

1. Configure in OpenRouter settings
2. Model appears automatically via `GET /modelconfigs`

### Add a new starter template

1. Create template in `starters/`
2. Register it in `server/src/starters.ts`

### Debug a failed session

1. Check `sessions.error` in DB
2. Check session `status` and `error` for the failure point
3. Look under `SESSION_WORK_ROOT` for the session project directory

## File Structure Summary

```
├── server/              # Express API + pi-agent orchestration
│   ├── src/
│   │   ├── index.ts     # API endpoints + startup/shutdown lifecycle
│   │   ├── child-process-tracker.ts  # Durable session Vite child tracking
│   │   ├── dev-server-registry.ts
│   │   └── data/        # DB schema + access layer
├── scripts/
│   └── ai-ui-comparator # Linux CLI: start/stop/status + child cleanup
├── starters/            # Project templates copied into session dirs
├── web-ui/              # React frontend
└── docker-compose.yml   # Local dev services
```
