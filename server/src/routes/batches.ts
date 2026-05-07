import { Router } from "express";
import {
  createBatch,
  createAgentInputSet,
  createSession,
  type BatchRecord,
  type BatchSessionRecord,
  getAllBatches,
  getBatchById,
  getSessionsByBatchId,
  batchExists,
  deleteSessionRowOnly,
  deleteBatchRowOnly,
  getPromptById,
} from "../data/access";
import { prepareSessionDeletion, removeBatchDirectoryIfExists } from "../utils";
import { type StarterTemplateId } from "../starters";
import { triggerSessionRun } from "./sessions";
import { getSessionPort, getDevServerStatus } from "../dev-server-registry";
import { parseWithSchema } from "../validation/http";
import {
  addBatchSessionsBodySchema,
  batchIdParamsSchema,
  createBatchBodySchema,
} from "../validation/schemas";
import { resolveThinkingLevelForOpenRouterModel } from "../agent/thinking-level";

const router: Router = Router();

type SessionDefinition = {
  modelConfig: { providerId: string; id: string };
  promptId: number;
  starterTemplate: StarterTemplateId;
  thinkingLevel?: string;
};

type CreatedSessionInput = {
  agentInputSetId: number;
  promptId: number;
  promptTitle: string;
  promptText: string;
  starterTemplate: StarterTemplateId;
};

function toApiSession(
  batch: Pick<BatchRecord, "id" | "name">,
  session: BatchSessionRecord,
) {
  return {
    ...session,
    batchId: batch.id,
    batchName: batch.name,
    port: getSessionPort(session.id),
    devServerStatus: getDevServerStatus(session.id),
  };
}

async function resolveSessionInput(
  sessionDefinition: SessionDefinition,
): Promise<CreatedSessionInput> {
  const prompt = await getPromptById(sessionDefinition.promptId);
  if (!prompt) {
    throw new Error("Prompt not found");
  }

  const agentInputSet = await createAgentInputSet(
    sessionDefinition.promptId,
    sessionDefinition.starterTemplate,
  );

  return {
    agentInputSetId: agentInputSet.id,
    promptId: prompt.id,
    promptTitle: prompt.title,
    promptText: prompt.description,
    starterTemplate: sessionDefinition.starterTemplate,
  };
}

function sessionResponse(
  batch: Pick<BatchRecord, "id" | "name">,
  sessionRow: { id: number; thinkingLevel: string },
  modelConfig: { providerId: string; id: string },
  resolvedInput: CreatedSessionInput,
) {
  return toApiSession(batch, {
    id: sessionRow.id,
    agentInputSetId: resolvedInput.agentInputSetId,
    opencodeSessionId: null,
    batchId: batch.id,
    batchName: batch.name,
    modelId: modelConfig.id,
    providerId: modelConfig.providerId,
    thinkingLevel: sessionRow.thinkingLevel,
    promptId: resolvedInput.promptId,
    promptTitle: resolvedInput.promptTitle,
    promptText: resolvedInput.promptText,
    starterTemplate: resolvedInput.starterTemplate,
    status: "uninitialized" as const,
    error: null,
  });
}

function batchResponse(batch: BatchRecord) {
  return {
    ...batch,
    sessions: batch.sessions.map((session) => toApiSession(batch, session)),
  };
}

function duplicateKeyForRequest(sessionDefinition: SessionDefinition) {
  const thinkingLevel = resolveThinkingLevelForOpenRouterModel(
    sessionDefinition.modelConfig.id,
    sessionDefinition.thinkingLevel,
  );
  return `${sessionDefinition.modelConfig.providerId}\0${sessionDefinition.modelConfig.id}\0${sessionDefinition.promptId}\0${sessionDefinition.starterTemplate}\0${thinkingLevel}`;
}

function skippedDuplicateResponse(sessionDefinition: SessionDefinition) {
  return {
    providerId: sessionDefinition.modelConfig.providerId,
    modelId: sessionDefinition.modelConfig.id,
    promptId: sessionDefinition.promptId,
    starterTemplate: sessionDefinition.starterTemplate,
    thinkingLevel: resolveThinkingLevelForOpenRouterModel(
      sessionDefinition.modelConfig.id,
      sessionDefinition.thinkingLevel,
    ),
  };
}

function getRequestErrorStatus(errorMessage: string): number {
  return /Prompt not found|Invalid starter template/i.test(errorMessage) ? 400 : 500;
}

// Create a batch with sessions (without running the prompt yet)
router.post("/batches", async (req, res) => {
  const body = parseWithSchema(createBatchBodySchema, req.body, res);
  if (!body) return;

  const requestedSessions = body.sessions as SessionDefinition[];

  try {
    const batch = await createBatch();

    const createdSessions = [];
    for (const requestedSession of requestedSessions) {
      const resolvedInput = await resolveSessionInput(requestedSession);
      const thinkingLevel = resolveThinkingLevelForOpenRouterModel(
        requestedSession.modelConfig.id,
        requestedSession.thinkingLevel,
      );
      const session = await createSession(
        requestedSession.modelConfig.providerId,
        requestedSession.modelConfig.id,
        batch.id,
        resolvedInput.agentInputSetId,
        thinkingLevel,
      );
      createdSessions.push(
        sessionResponse(batch, session, requestedSession.modelConfig, resolvedInput),
      );
    }

    res.json({
      success: true,
      data: {
        batchId: batch.id,
        sessions: createdSessions,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error("Failed to create batch:", errorMessage);
    res
      .status(getRequestErrorStatus(errorMessage))
      .json({ success: false, error: errorMessage });
  }
});

// Add sessions to an existing batch with explicit input selection.
router.post("/batches/:id/sessions", async (req, res) => {
  const params = parseWithSchema(batchIdParamsSchema, req.params, res);
  if (!params) return;
  const batchId = params.id;

  const body = parseWithSchema(addBatchSessionsBodySchema, req.body, res);
  if (!body) return;
  const requestedSessions = body.sessions as SessionDefinition[];

  try {
    const batch = await getBatchById(batchId);
    if (!batch) {
      return res.status(404).json({ success: false, error: "Batch not found" });
    }

    const existing = new Set(
      batch.sessions.map(
        (s) =>
          `${s.providerId}\0${s.modelId}\0${s.promptId}\0${s.starterTemplate}\0${s.thinkingLevel}`,
      ),
    );

    const skippedDuplicates: Array<{
      providerId: string;
      modelId: string;
      promptId: number;
      starterTemplate: StarterTemplateId;
      thinkingLevel: string;
    }> = [];
    const added: ReturnType<typeof sessionResponse>[] = [];

    for (const requestedSession of requestedSessions) {
      const duplicateKey = duplicateKeyForRequest(requestedSession);
      if (existing.has(duplicateKey)) {
        skippedDuplicates.push(skippedDuplicateResponse(requestedSession));
        continue;
      }

      const resolvedInput = await resolveSessionInput(requestedSession);
      existing.add(duplicateKey);
      const thinkingLevel = resolveThinkingLevelForOpenRouterModel(
        requestedSession.modelConfig.id,
        requestedSession.thinkingLevel,
      );
      const session = await createSession(
        requestedSession.modelConfig.providerId,
        requestedSession.modelConfig.id,
        batchId,
        resolvedInput.agentInputSetId,
        thinkingLevel,
      );
      added.push(
        sessionResponse(batch, session, requestedSession.modelConfig, resolvedInput),
      );
    }

    res.json({
      success: true,
      data: {
        batchId,
        added,
        skippedDuplicates,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error("Failed to add batch sessions:", errorMessage);
    res
      .status(getRequestErrorStatus(errorMessage))
      .json({ success: false, error: errorMessage });
  }
});

// Run every session in the batch that is still uninitialized or setup_failed
router.post("/batches/:id/run", async (req, res) => {
  const params = parseWithSchema(batchIdParamsSchema, req.params, res);
  if (!params) return;
  const batchId = params.id;

  try {
    const batch = await getBatchById(batchId);
    if (!batch) {
      return res.status(404).json({ success: false, error: "Batch not found" });
    }

    const runnable = batch.sessions.filter(
      (s) => s.status === "uninitialized" || s.status === "setup_failed",
    );

    const results = await Promise.all(
      runnable.map(async (s) => {
        const r = await triggerSessionRun(s.id);
        if (r.ok) {
          return {
            sessionId: s.id,
            status: "started" as const,
          };
        }
        return {
          sessionId: s.id,
          status: "failed" as const,
          error: r.error,
        };
      }),
    );

    const skipped = batch.sessions.filter(
      (s) => s.status !== "uninitialized" && s.status !== "setup_failed",
    ).length;

    res.json({
      success: true,
      data: {
        batchId,
        results,
        skippedNotRunnable: skipped,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error("Failed to run batch:", errorMessage);
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Get all batches
router.get("/batches", async (req, res) => {
  try {
    const batchList = await getAllBatches();
    res.json({
      success: true,
      data: batchList,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Delete a batch and all of its sessions (cleanup processes + directories)
router.delete("/batches/:id", async (req, res) => {
  const params = parseWithSchema(batchIdParamsSchema, req.params, res);
  if (!params) return;
  const batchId = params.id;

  try {
    if (!(await batchExists(batchId))) {
      return res.status(404).json({ success: false, error: "Batch not found" });
    }

    const sessionRows = await getSessionsByBatchId(batchId);
    const deletedSessionIds: number[] = [];
    let anySessionDirectory: string | null = null;

    for (const s of sessionRows) {
      const prep = await prepareSessionDeletion(s.id);
      if (prep.ok) {
        anySessionDirectory = prep.sessionDirectory;
      }
      const removed = await deleteSessionRowOnly(s.id);
      if (removed) deletedSessionIds.push(s.id);
    }

    if (anySessionDirectory) {
      await removeBatchDirectoryIfExists(anySessionDirectory);
    }

    const removed = await deleteBatchRowOnly(batchId);
    if (!removed) {
      return res.status(500).json({
        success: false,
        error: "Batch could not be deleted (sessions may still exist)",
      });
    }

    res.json({
      success: true,
      data: {
        batchId,
        deletedSessionIds,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error("Failed to delete batch:", errorMessage);
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Get a specific batch by ID
router.get("/batches/:id", async (req, res) => {
  const params = parseWithSchema(batchIdParamsSchema, req.params, res);
  if (!params) return;
  const batchId = params.id;

  try {
    const batch = await getBatchById(batchId);
    if (!batch) {
      return res.status(404).json({ success: false, error: "Batch not found" });
    }
    res.json({
      success: true,
      data: batchResponse(batch),
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

export default router;
