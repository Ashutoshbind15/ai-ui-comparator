import { Router } from "express";
import { configureSubDirectory } from "../utils";
import {
  type StarterTemplateId,
  getStarterSystemPrompt,
  parseStarterTemplateId,
} from "../starters";
import {
  updateSessionStatus,
  getSession,
  getSessionsByIds,
  deleteSessionAfterCleanup,
  tryClaimSessionForRun,
} from "../data/access";
import {
  startDevServer,
  stopDevServer,
  getDevServerStatus,
  getSessionPort,
  getActiveSessionIds,
} from "../dev-server-registry";
import { sessionEventManager } from "../events";
import { DEFAULT_SYSTEM_PROMPT } from "../agent/agent";
import {
  hasActiveAgentWorker,
  killAgentWorker,
  runAgentInWorker,
} from "../agent/agent-runner";
import { isThinkingLevel } from "../agent/thinking-level";
import type { ThinkingLevel } from "@earendil-works/pi-agent-core";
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
 * Runs the full lifecycle for a single agent session, then starts the dev
 * server.  Port allocation + spawn are handled atomically by the registry.
 */
async function runAgentSessionWithDevServer(
  sessionId: number,
  modelConfig: { providerId: string; id: string },
  thinkingLevelRaw: string,
  message: string,
  codePath: string,
  starterTemplate: StarterTemplateId,
) {
  try {
    await configureSubDirectory(codePath, sessionId, starterTemplate);

    const thinkingLevel: ThinkingLevel = isThinkingLevel(thinkingLevelRaw)
      ? thinkingLevelRaw
      : "medium";

    await updateSessionStatus(sessionId, "ready");
    await updateSessionStatus(sessionId, "prompting");

    sessionEventManager.startListening(sessionId);

    let streamEndMessage = "Session completed";
    try {
      // Agent turn runs in a sandboxed child process. Slim events arrive via
      // NDJSON and are pushed into the SSE stream by SessionEventManager.
      const result = await runAgentInWorker({
        sessionId,
        workingDir: codePath,
        modelId: modelConfig.id,
        thinkingLevel,
        systemPrompt:
          getStarterSystemPrompt(starterTemplate) ?? DEFAULT_SYSTEM_PROMPT,
        prompt: message,
      });

      const failure =
        result.errorMessage ?? sessionEventManager.getSessionFailure(sessionId);
      if (failure) {
        streamEndMessage = `Session failed: ${failure}`;
        throw new Error(failure);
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

    // Port allocation + spawn are a single atomic operation inside the
    // registry -- no separate findAndReservePort / releasePort needed.
    const devResult = await startDevServer(sessionId, codePath);
    if (!devResult.success) {
      console.error(
        `Failed to start dev server for session ${sessionId}:`,
        devResult.error,
      );
    }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error(`Session ${sessionId} failed:`, errorMessage);

    killAgentWorker(sessionId);
    await updateSessionStatus(sessionId, "failed", errorMessage);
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

  if (session.status !== "uninitialized" && session.status !== "setup_failed") {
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
      error: "No message provided and the session has no linked prompt text",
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

  if (hasActiveAgentWorker(sessionId)) {
    return {
      ok: false,
      error: "Agent worker is already running for this session",
      statusCode: 409,
    };
  }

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
    session.thinkingLevel,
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
    const runningIds = getActiveSessionIds();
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

    // The registry's startDevServer is idempotent -- if already running it
    // returns the current port without re-spawning.
    const codePath = resolveSessionAbsolutePath({
      sessionId: session.id,
      batchId: session.batchId,
      batchName: session.batchName,
      providerId: session.providerId,
      modelId: session.modelId,
    });

    const result = await startDevServer(sessionId, codePath);
    if (!result.success) {
      return res.status(500).json({
        success: false,
        error: result.error || "Failed to start dev server",
      });
    }

    res.json({
      success: true,
      data: {
        sessionId,
        port: result.port,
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
