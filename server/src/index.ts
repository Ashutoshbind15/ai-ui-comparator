import express from "express";
import "dotenv/config";
import cors from "cors";
import { SandboxManager } from "@anthropic-ai/sandbox-runtime";
import { killAllAgentWorkers } from "./agent/agent-runner";
import { validateSessionWorkRootAtStartup } from "./session-paths";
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

function shutdown(signal: string) {
  console.log(`[server] ${signal} received; stopping agent workers`);
  killAllAgentWorkers();
  process.exit(0);
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

const port = Number(process.env.API_PORT) || 3000;

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
