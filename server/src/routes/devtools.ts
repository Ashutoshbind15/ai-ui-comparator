import { Router } from "express";
import {
  PORT_RANGE_START,
  PORT_RANGE_END,
  getSessionIdForPort,
  getDevServerStatus,
  terminateProcessOnPort,
} from "../dev-server-registry";
import { getSession } from "../data/access";
import net from "net";
import { parseWithSchema } from "../validation/http";
import { managedPortParamsSchema } from "../validation/schemas";

const router: Router = Router();

type PortEntry =
  | { port: number; status: "free" }
  | {
      port: number;
      status: "session";
      sessionId: number;
      modelId: string;
      providerId: string;
      batchId: number | null;
      devServerStatus: string;
    }
  | { port: number; status: "untracked" };

function isPortFreeOnOS(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, "0.0.0.0");
  });
}

router.get("/devtools/ports", async (_req, res) => {
  try {
    const ports: PortEntry[] = [];

    for (let port = PORT_RANGE_START; port <= PORT_RANGE_END; port++) {
      const sessionId = getSessionIdForPort(port);

      if (sessionId != null) {
        const session = await getSession(sessionId);
        ports.push({
          port,
          status: "session",
          sessionId,
          modelId: session?.modelId ?? "unknown",
          providerId: session?.providerId ?? "unknown",
          batchId: session?.batchId ?? null,
          devServerStatus: getDevServerStatus(sessionId),
        });
        continue;
      }

      const free = await isPortFreeOnOS(port);
      ports.push(free ? { port, status: "free" } : { port, status: "untracked" });
    }

    res.json({
      success: true,
      data: {
        range: { start: PORT_RANGE_START, end: PORT_RANGE_END },
        ports,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

router.post("/devtools/ports/:port/terminate", async (req, res) => {
  const params = parseWithSchema(managedPortParamsSchema, req.params, res);
  if (!params) return;
  const port = params.port;

  try {
    await terminateProcessOnPort(port);
    res.json({ success: true, data: { port, status: "terminated" } });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

export default router;
