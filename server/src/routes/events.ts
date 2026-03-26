import { Router } from "express";
import { getSession } from "../data/access";
import { sessionEventManager } from "../events";

const router: Router = Router();

/**
 * SSE endpoint — streams real-time opencode events for a session.
 *
 * The client connects via EventSource and receives events like:
 *   event: status
 *   data: {"message":"Thinking...","timestamp":1711468800000}
 */
router.get("/data/:sessionId", async (req, res) => {
  const sessionId = parseInt(req.params.sessionId);
  if (isNaN(sessionId)) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid session ID" });
  }

  // Verify session exists
  const session = await getSession(sessionId);
  if (!session) {
    return res.status(404).json({ success: false, error: "Session not found" });
  }

  // SSE headers
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();

  // Register this client with the event manager
  sessionEventManager.setClient(sessionId, res);

  // Cleanup on disconnect
  req.on("close", () => {
    sessionEventManager.removeClient(sessionId);
  });
});

export default router;
