import express from "express";
import "dotenv/config";
import cors from "cors";
import infoRoutes from "./routes/info";
import batchesRoutes from "./routes/batches";
import sessionsRoutes from "./routes/sessions";
import promptsRoutes from "./routes/prompts";
import eventsRoutes from "./routes/events";

const app = express();
app.use(express.json());
app.use(cors());

app.get("/", (req, res) => {
  res.send("Hello World");
});

app.use("/", infoRoutes);
app.use("/", batchesRoutes);
app.use("/", sessionsRoutes);
app.use("/", promptsRoutes);
app.use("/", eventsRoutes);

app.listen(3000, () => {
  console.log("Server is running on port 3000");
});
