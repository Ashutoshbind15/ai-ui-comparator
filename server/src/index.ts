import express from "express";
import "dotenv/config";
import cors from "cors";
import { SandboxManager } from "@anthropic-ai/sandbox-runtime";
import { killAllAgentWorkers } from "./agent/agent-runner";
import { validateSessionWorkRootAtStartup } from "./session-paths";
import {
  reapOrphanedSessionDevServers,
  stopAllDevServers,
} from "./dev-server-registry";
import infoRoutes from "./routes/info";
import batchesRoutes from "./routes/batches";
import sessionsRoutes from "./routes/sessions";
import promptLibRoutes from "./routes/promptLib";
import eventsRoutes from "./routes/events";
import devtoolsRoutes from "./routes/devtools";

const app = express();
app.use(express.json());
app.use(cors());

app.get("/", (req, res) => {
  res.send("Hello World");
});

app.use("/", infoRoutes);
app.use("/", batchesRoutes);
app.use("/", sessionsRoutes);
app.use("/", promptLibRoutes);
app.use("/", eventsRoutes);
app.use("/", devtoolsRoutes);

try {
  validateSessionWorkRootAtStartup();
} catch (err) {
  console.error(
    "[sessions] Invalid SESSION_WORK_ROOT:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
}

if (!process.env.OPENROUTER_API_KEY?.trim()) {
  console.error("[server] OPENROUTER_API_KEY must be set");
  process.exit(1);
}

{
  const deps = SandboxManager.checkDependencies();
  if (deps.errors.length > 0) {
    console.error(
      "[server] Sandbox dependencies not available:",
      deps.errors.join(", "),
    );
    process.exit(1);
  }
  for (const warning of deps.warnings) {
    console.warn("[server] Sandbox warning:", warning);
  }
}

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`[server] ${signal} received; stopping dev servers and agent workers`);

  const timeout = new Promise<void>((resolve) => {
    setTimeout(() => {
      console.warn("[server] Shutdown timed out after 8s; forcing exit");
      resolve();
    }, 8000);
  });

  await Promise.race([
    (async () => {
      await stopAllDevServers();
      killAllAgentWorkers();
    })(),
    timeout,
  ]);

  process.exit(0);
}

process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});
process.once("SIGINT", () => {
  void shutdown("SIGINT");
});

async function main(): Promise<void> {
  await reapOrphanedSessionDevServers();

  const port = Number(process.env.API_PORT) || 3000;

  app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
  });
}

main().catch((err) => {
  console.error("[server] Failed to start:", err);
  process.exit(1);
});
