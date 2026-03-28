import { Router } from "express";
import {
  configureSubDirectory,
  createOpencodeSession,
  prompt,
  startDevServer,
  stopDevServer,
} from "../utils";
import { opencodeClient } from "../lib";
import {
  type StarterTemplateId,
  parseStarterTemplateId,
} from "../starters";
import {
  updateSessionStatus,
  setOpencodeSessionId,
  reservePort,
  releasePort,
  getSession,
  getRunningSessions,
  getBatchById,
  deleteSessionAfterCleanup,
} from "../data/access";
import { sessionEventManager } from "../events";
import { prepareSessionDeletion, removeBatchDirectoryIfExists } from "../utils";
import { resolveSessionAbsolutePath } from "../session-paths";

const router: Router = Router();

/**
 * Runs the full lifecycle for a single agent session with dev server:
 * 1. Setup directory (async, can be slow)
 * 2. Create opencode session
 * 3. Update DB session to ready
 * 4. Run prompt
 * 5. Start dev server
 *
 * Handles failures at each stage and updates DB accordingly.
 */
async function runAgentSessionWithDevServer(
  sessionId: number,
  modelConfig: { providerId: string; id: string },
  message: string,
  codePath: string,
  port: number,
  starterTemplate: StarterTemplateId,
) {
  try {
    // Step 1: Setup directory (this can be slow)
    await configureSubDirectory(codePath, starterTemplate);

    // Step 2: Create opencode session
    const opencodeSession = await createOpencodeSession(
      opencodeClient,
      codePath,
    );
    if (opencodeSession.error) {
      await updateSessionStatus(
        sessionId,
        "setup_failed",
        `Failed to create opencode session: ${opencodeSession.error}`,
      );
      await releasePort(sessionId);
      return;
    }

    // Step 3: Set opencode session ID and mark session as ready
    await setOpencodeSessionId(sessionId, opencodeSession.data.id);
    await updateSessionStatus(sessionId, "ready");

    // Step 4: Start prompting
    await updateSessionStatus(sessionId, "prompting");

    // Step 5: Start event listener before prompting so SSE clients get events
    sessionEventManager.startListening(sessionId, codePath);

    // Step 6: Run the prompt
    try {
      await prompt(
        opencodeClient,
        opencodeSession.data.id,
        message,
        modelConfig.id,
        modelConfig.providerId,
        codePath,
        starterTemplate,
      );
    } finally {
      // Always stop the event listener when prompting ends
      sessionEventManager.stopListening(sessionId);
    }

    // Step 7: Mark session as completed
    await updateSessionStatus(sessionId, "completed");

    // Step 8: Start dev server
    const devServerResult = await startDevServer(sessionId, codePath, port);
    if (!devServerResult.success) {
      console.error(
        `Failed to start dev server for session ${sessionId}:`,
        devServerResult.error,
      );
      // Dev server status is already set to "error" in startDevServer
      // Release the port since the dev server isn't using it
      await releasePort(sessionId);
    }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error(`Session ${sessionId} failed:`, errorMessage);

    // Update session to failed state and release port
    await updateSessionStatus(sessionId, "failed", errorMessage);
    await releasePort(sessionId);
  }
}

export type TriggerSessionRunResult =
  | { ok: true; sessionId: number; port: number }
  | { ok: false; error: string; statusCode: number };

/**
 * Validates, reserves a port, and kicks off the async agent + dev server pipeline.
 * Used by POST /sessions/:id/run and POST /batches/:id/run.
 */
export async function triggerSessionRun(
  sessionId: number,
  message?: string,
): Promise<TriggerSessionRunResult> {
  const session = await getSession(sessionId);
  if (!session) {
    return { ok: false, error: "Session not found", statusCode: 404 };
  }

  let starterTemplate: StarterTemplateId;
  try {
    starterTemplate = parseStarterTemplateId(session.starterTemplate);
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Invalid starter template";
    return { ok: false, error: errorMessage, statusCode: 400 };
  }

  if (
    session.status !== "uninitialized" &&
    session.status !== "setup_failed"
  ) {
    return {
      ok: false,
      error: "Session is not in a runnable state",
      statusCode: 400,
    };
  }

  if (
    session.devServerStatus === "running" ||
    session.devServerStatus === "starting"
  ) {
    return {
      ok: false,
      error: "Session dev server is already running or starting",
      statusCode: 400,
    };
  }

  const batch = session.batchId ? await getBatchById(session.batchId) : null;
  const promptMessage = message || batch?.prompt;

  if (!promptMessage) {
    return {
      ok: false,
      error: "No message provided and batch has no stored prompt",
      statusCode: 400,
    };
  }

  const port = await reservePort(sessionId);
  if (!port) {
    return { ok: false, error: "No available ports", statusCode: 503 };
  }

  const codePath = resolveSessionAbsolutePath({
    sessionId: session.id,
    batchId: session.batchId,
    batchName: session.batchName,
    providerId: session.providerId,
    modelId: session.modelId,
  });

  runAgentSessionWithDevServer(
    sessionId,
    { providerId: session.providerId, id: session.modelId },
    promptMessage,
    codePath,
    port,
    starterTemplate,
  ).catch((e) => {
    console.error(`Unexpected error in session ${sessionId}:`, e);
  });

  return { ok: true, sessionId, port };
}

// Get all running sessions (dev server running)
router.get("/sessions/running", async (req, res) => {
  try {
    const running = await getRunningSessions();
    res.json({
      success: true,
      data: running,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Delete a session (stop dev server, remove files, delete DB row; empty batch removed)
router.delete("/sessions/:id", async (req, res) => {
  const sessionId = parseInt(req.params.id);
  if (isNaN(sessionId)) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid session ID" });
  }

  try {
    const prep = await prepareSessionDeletion(sessionId);
    if (!prep.ok) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }

    const result = await deleteSessionAfterCleanup(sessionId);
    if (!result) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }

    if (result.batchDeleted) {
      await removeBatchDirectoryIfExists(prep.sessionDirectory);
    }

    res.json({
      success: true,
      data: {
        sessionId,
        batchId: result.batchId,
        batchDeleted: result.batchDeleted,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Get a specific session by ID
router.get("/sessions/:id", async (req, res) => {
  const sessionId = parseInt(req.params.id);
  if (isNaN(sessionId)) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid session ID" });
  }

  try {
    const session = await getSession(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }
    res.json({
      success: true,
      data: session,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Run a session: setup directory, reserve port, run prompt, start dev server
router.post("/sessions/:id/run", async (req, res) => {
  const sessionId = parseInt(req.params.id);
  if (isNaN(sessionId)) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid session ID" });
  }

  const { message } = req.body;

  try {
    const result = await triggerSessionRun(sessionId, message);
    if (!result.ok) {
      return res
        .status(result.statusCode)
        .json({ success: false, error: result.error });
    }

    res.json({
      success: true,
      data: {
        sessionId: result.sessionId,
        port: result.port,
        status: "starting",
        message: "Session setup started",
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Start dev server for a session (if already setup)
router.post("/sessions/:id/start-dev", async (req, res) => {
  const sessionId = parseInt(req.params.id);
  if (isNaN(sessionId)) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid session ID" });
  }

  try {
    const session = await getSession(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }

    // Check if session is already running
    if (
      session.devServerStatus === "running" ||
      session.devServerStatus === "starting"
    ) {
      return res.json({
        success: true,
        data: {
          sessionId,
          port: session.port,
          status: session.devServerStatus,
        },
      });
    }

    // Reserve a port
    const port = await reservePort(sessionId);
    if (!port) {
      return res.status(503).json({
        success: false,
        error: "No available ports",
      });
    }

    const codePath = resolveSessionAbsolutePath({
      sessionId: session.id,
      batchId: session.batchId,
      batchName: session.batchName,
      providerId: session.providerId,
      modelId: session.modelId,
    });

    // Start the dev server
    const result = await startDevServer(sessionId, codePath, port);
    if (!result.success) {
      await releasePort(sessionId);
      return res.status(500).json({
        success: false,
        error: result.error || "Failed to start dev server",
      });
    }

    res.json({
      success: true,
      data: {
        sessionId,
        port,
        status: "running",
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Stop dev server for a session
router.post("/sessions/:id/stop-dev", async (req, res) => {
  const sessionId = parseInt(req.params.id);
  if (isNaN(sessionId)) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid session ID" });
  }

  try {
    const session = await getSession(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }

    await stopDevServer(sessionId);
    await releasePort(sessionId);

    res.json({
      success: true,
      data: {
        sessionId,
        status: "stopped",
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

export default router;
