import { Router } from "express";
import {
  configureSubDirectory,
  createOpencodeSession,
  promptAsync,
  startDevServer,
  stopDevServer,
  getDevServerStatus,
  getRunningDevServerSessionIds,
} from "../utils";
import { opencodeClient } from "../lib";
import {
  type StarterTemplateId,
  parseStarterTemplateId,
} from "../starters";
import {
  updateSessionStatus,
  setOpencodeSessionId,
  getSession,
  getSessionsByIds,
  deleteSessionAfterCleanup,
  tryClaimSessionForRun,
} from "../data/access";
import { findAndReservePort, releasePort, getSessionPort } from "../ports";
import { sessionEventManager } from "../events";
import { getLatestAssistantMessageError } from "../opencode-errors";
import { prepareSessionDeletion, removeBatchDirectoryIfExists } from "../utils";
import { resolveSessionAbsolutePath } from "../session-paths";
import { parseWithSchema } from "../validation/http";
import {
  sessionIdParamsSchema,
  sessionRunBodySchema,
} from "../validation/schemas";

const router: Router = Router();

/** Enrich a session row from the DB with ephemeral dev-server state. */
function withDevServerState<T extends { id: number }>(
  session: T,
): T & { port: number | null; devServerStatus: string } {
  return {
    ...session,
    port: getSessionPort(session.id),
    devServerStatus: getDevServerStatus(session.id),
  };
}

/**
 * Runs the full lifecycle for a single agent session with dev server.
 * Port allocation is deferred until the dev server actually needs to start.
 */
async function runAgentSessionWithDevServer(
  sessionId: number,
  modelConfig: { providerId: string; id: string },
  message: string,
  codePath: string,
  starterTemplate: StarterTemplateId,
) {
  try {
    await configureSubDirectory(codePath, starterTemplate);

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
      return;
    }

    await setOpencodeSessionId(sessionId, opencodeSession.data.id);
    await updateSessionStatus(sessionId, "ready");
    await updateSessionStatus(sessionId, "prompting");

    sessionEventManager.startListening(sessionId, codePath);

    let streamEndMessage = "Session completed";
    try {
      // Fire the async prompt — returns immediately (204 No Content).
      await promptAsync(
        opencodeClient,
        opencodeSession.data.id,
        message,
        modelConfig.id,
        modelConfig.providerId,
        codePath,
        starterTemplate,
      );

      // Wait for the agent to finish by observing the SSE event stream
      // (busy → idle transition).  Default timeout: 30 minutes.
      await sessionEventManager.waitForCompletion(sessionId);

      const assistantError =
        sessionEventManager.getSessionFailure(sessionId) ??
        (await getLatestAssistantMessageError(
          opencodeClient,
          opencodeSession.data.id,
          codePath,
        ));
      if (assistantError) {
        streamEndMessage = `Session failed: ${assistantError}`;
        throw new Error(assistantError);
      }
    } catch (error) {
      streamEndMessage = `Session failed: ${
        error instanceof Error ? error.message : "Unknown error"
      }`;
      throw error;
    } finally {
      sessionEventManager.stopListening(sessionId, streamEndMessage);
    }

    await updateSessionStatus(sessionId, "completed");

    const port = await findAndReservePort(sessionId);
    if (!port) {
      console.error(
        `No available port for session ${sessionId} — skipping dev server`,
      );
      return;
    }

    const devServerResult = await startDevServer(sessionId, codePath, port);
    if (!devServerResult.success) {
      console.error(
        `Failed to start dev server for session ${sessionId}:`,
        devServerResult.error,
      );
      releasePort(sessionId);
    }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error(`Session ${sessionId} failed:`, errorMessage);

    await updateSessionStatus(sessionId, "failed", errorMessage);
    releasePort(sessionId);
  }
}

export type TriggerSessionRunResult =
  | { ok: true; sessionId: number }
  | { ok: false; error: string; statusCode: number };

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

  const devStatus = getDevServerStatus(sessionId);
  if (devStatus === "running" || devStatus === "starting") {
    return {
      ok: false,
      error: "Session dev server is already running or starting",
      statusCode: 400,
    };
  }

  const promptMessage = message || session.promptText;

  if (!promptMessage) {
    return {
      ok: false,
      error: "No message provided and the batch has no linked prompt text",
      statusCode: 400,
    };
  }

  const codePath = resolveSessionAbsolutePath({
    sessionId: session.id,
    batchId: session.batchId,
    batchName: session.batchName,
    providerId: session.providerId,
    modelId: session.modelId,
  });

  const claimed = await tryClaimSessionForRun(sessionId);
  if (!claimed) {
    return {
      ok: false,
      error:
        "Session is already starting or no longer runnable. Refresh if this persists.",
      statusCode: 409,
    };
  }

  runAgentSessionWithDevServer(
    sessionId,
    { providerId: session.providerId, id: session.modelId },
    promptMessage,
    codePath,
    starterTemplate,
  ).catch((e) => {
    console.error(`Unexpected error in session ${sessionId}:`, e);
  });

  return { ok: true, sessionId };
}

// Running sessions — sourced from in-memory state, enriched from DB
router.get("/sessions/running", async (req, res) => {
  try {
    const runningIds = getRunningDevServerSessionIds();
    const rows = await getSessionsByIds(runningIds);
    res.json({
      success: true,
      data: rows.map(withDevServerState),
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

router.delete("/sessions/:id", async (req, res) => {
  const params = parseWithSchema(sessionIdParamsSchema, req.params, res);
  if (!params) return;
  const sessionId = params.id;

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

router.get("/sessions/:id", async (req, res) => {
  const params = parseWithSchema(sessionIdParamsSchema, req.params, res);
  if (!params) return;
  const sessionId = params.id;

  try {
    const session = await getSession(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }
    res.json({
      success: true,
      data: withDevServerState(session),
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

router.post("/sessions/:id/run", async (req, res) => {
  const params = parseWithSchema(sessionIdParamsSchema, req.params, res);
  if (!params) return;
  const sessionId = params.id;

  const body = parseWithSchema(sessionRunBodySchema, req.body, res);
  if (!body) return;
  const { message } = body;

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

router.post("/sessions/:id/start-dev", async (req, res) => {
  const params = parseWithSchema(sessionIdParamsSchema, req.params, res);
  if (!params) return;
  const sessionId = params.id;

  try {
    const session = await getSession(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }

    const devStatus = getDevServerStatus(sessionId);
    if (devStatus === "running" || devStatus === "starting") {
      return res.json({
        success: true,
        data: {
          sessionId,
          port: getSessionPort(sessionId),
          status: devStatus,
        },
      });
    }

    const port = await findAndReservePort(sessionId);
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

    const result = await startDevServer(sessionId, codePath, port);
    if (!result.success) {
      releasePort(sessionId);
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

router.post("/sessions/:id/stop-dev", async (req, res) => {
  const params = parseWithSchema(sessionIdParamsSchema, req.params, res);
  if (!params) return;
  const sessionId = params.id;

  try {
    const session = await getSession(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }

    await stopDevServer(sessionId);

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
