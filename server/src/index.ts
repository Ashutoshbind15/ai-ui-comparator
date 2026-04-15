import express from "express";
import "dotenv/config";
import cors from "cors";
import { validateSessionWorkRootAtStartup } from "./session-paths";
import infoRoutes from "./routes/info";
import batchesRoutes from "./routes/batches";
import sessionsRoutes from "./routes/sessions";
import promptLibRoutes from "./routes/promptLib";
import eventsRoutes from "./routes/events";
import devtoolsRoutes from "./routes/devtools";
import { ensureCodeRunnerImageBuilt } from "./docker";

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

try {
  await ensureCodeRunnerImageBuilt();
  console.log("[coderunner] Docker image build finished (tag: coderunner)");
} catch (err) {
  console.error(
    "[coderunner] Failed to build Docker image — container runs require a working Docker daemon and this image:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
}

app.listen(3000, () => {
  console.log("Server is running on port 3000");
});
