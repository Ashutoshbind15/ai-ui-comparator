import { Router } from "express";
import {
  createBatch,
  createSession,
  getAllBatches,
  getBatchById,
  getSessionsByBatchId,
  batchExists,
  deleteSessionRowOnly,
  deleteBatchRowOnly,
} from "../data/access";
import { prepareSessionDeletion, removeBatchDirectoryIfExists, getDevServerStatus } from "../utils";
import {
  type StarterTemplateId,
  parseStarterTemplateId,
} from "../starters";
import { triggerSessionRun } from "./sessions";
import { getSessionPort } from "../ports";

const router: Router = Router();

// Create a batch with sessions (without running the prompt yet)
router.post("/batches", async (req, res) => {
  const { modelConfigs, prompt: batchPrompt, starterTemplate } = req.body;
  if (
    !modelConfigs ||
    !Array.isArray(modelConfigs) ||
    modelConfigs.length === 0
  ) {
    return res.status(400).json({
      success: false,
      error: "modelConfigs is required and must be a non-empty array",
    });
  }

  let starterTemplateId: StarterTemplateId;
  try {
    starterTemplateId = parseStarterTemplateId(starterTemplate);
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Invalid starter template";
    return res.status(400).json({ success: false, error: errorMessage });
  }

  try {
    // Create batch with the prompt
    const batch = await createBatch(modelConfigs, batchPrompt);

    // Create all sessions upfront in setup_pending state
    const sessionInfos: {
      sessionId: number;
      modelConfig: { providerId: string; id: string };
    }[] = [];

    for (const modelConfig of modelConfigs) {
      const session = await createSession(
        modelConfig.providerId,
        modelConfig.id,
        batch.id,
        starterTemplateId,
      );

      sessionInfos.push({
        sessionId: session.id,
        modelConfig,
      });
    }

    res.json({
      success: true,
      data: {
        batchId: batch.id,
        sessions: sessionInfos.map((s) => ({
          id: s.sessionId,
          modelConfig: s.modelConfig,
          starterTemplate: starterTemplateId,
          status: "uninitialized",
          devServerStatus: "stopped",
        })),
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error("Failed to create batch:", errorMessage);
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Add sessions (models) to an existing batch — uses the same starter as existing sessions
router.post("/batches/:id/sessions", async (req, res) => {
  const batchId = parseInt(req.params.id);
  if (isNaN(batchId)) {
    return res.status(400).json({ success: false, error: "Invalid batch ID" });
  }

  const { modelConfigs } = req.body;
  if (!modelConfigs || !Array.isArray(modelConfigs) || modelConfigs.length === 0) {
    return res.status(400).json({
      success: false,
      error: "modelConfigs is required and must be a non-empty array",
    });
  }

  try {
    const batch = await getBatchById(batchId);
    if (!batch) {
      return res.status(404).json({ success: false, error: "Batch not found" });
    }

    if (batch.sessions.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Batch has no sessions; cannot infer starter template",
      });
    }

    let starterTemplateId: StarterTemplateId;
    try {
      starterTemplateId = parseStarterTemplateId(batch.sessions[0]!.starterTemplate);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Invalid starter template";
      return res.status(400).json({ success: false, error: errorMessage });
    }

    const existing = new Set(
      batch.sessions.map((s) => `${s.providerId}\0${s.modelId}`),
    );

    const skippedDuplicates: { providerId: string; id: string }[] = [];
    const added: { sessionId: number; modelConfig: { providerId: string; id: string } }[] =
      [];

    for (const modelConfig of modelConfigs as {
      providerId: string;
      id: string;
    }[]) {
      if (!modelConfig?.providerId || !modelConfig?.id) {
        return res.status(400).json({
          success: false,
          error: "Each modelConfig must include providerId and id",
        });
      }
      const key = `${modelConfig.providerId}\0${modelConfig.id}`;
      if (existing.has(key)) {
        skippedDuplicates.push({
          providerId: modelConfig.providerId,
          id: modelConfig.id,
        });
        continue;
      }
      existing.add(key);
      const session = await createSession(
        modelConfig.providerId,
        modelConfig.id,
        batchId,
        starterTemplateId,
      );
      added.push({
        sessionId: session.id,
        modelConfig: {
          providerId: modelConfig.providerId,
          id: modelConfig.id,
        },
      });
    }

    res.json({
      success: true,
      data: {
        batchId,
        added: added.map((a) => ({
          id: a.sessionId,
          modelConfig: a.modelConfig,
          starterTemplate: starterTemplateId,
          status: "uninitialized",
          devServerStatus: "stopped",
        })),
        skippedDuplicates,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error("Failed to add batch sessions:", errorMessage);
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Run every session in the batch that is still uninitialized or setup_failed
router.post("/batches/:id/run", async (req, res) => {
  const batchId = parseInt(req.params.id);
  if (isNaN(batchId)) {
    return res.status(400).json({ success: false, error: "Invalid batch ID" });
  }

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
  const batchId = parseInt(req.params.id);
  if (isNaN(batchId)) {
    return res.status(400).json({ success: false, error: "Invalid batch ID" });
  }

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
  const batchId = parseInt(req.params.id);
  if (isNaN(batchId)) {
    return res.status(400).json({ success: false, error: "Invalid batch ID" });
  }

  try {
    const batch = await getBatchById(batchId);
    if (!batch) {
      return res.status(404).json({ success: false, error: "Batch not found" });
    }
    res.json({
      success: true,
      data: {
        ...batch,
        sessions: batch.sessions.map((s) => ({
          ...s,
          port: getSessionPort(s.id),
          devServerStatus: getDevServerStatus(s.id),
        })),
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

export default router;
