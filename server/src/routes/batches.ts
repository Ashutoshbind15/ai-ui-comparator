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
import { prepareSessionDeletion, removeBatchDirectoryIfExists } from "../utils";
import {
  type StarterTemplateId,
  parseStarterTemplateId,
} from "../starters";

const router: Router = Router();

// Convert batch name to filesystem-safe slug
const slugify = (text: string): string => {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-") // Replace spaces with dashes
    .replace(/[^a-z0-9-]/g, ""); // Remove non-alphanumeric chars except dashes
};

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
    const batchSlug = slugify(batch.name || `batch-${batch.id}`);

    // Create all sessions upfront in setup_pending state
    const sessionInfos: {
      sessionId: number;
      modelConfig: { providerId: string; id: string };
      directory: string;
    }[] = [];

    for (const modelConfig of modelConfigs) {
      const subDirectory = `${batchSlug}/${modelConfig.providerId}-${modelConfig.id}`;
      const directory = `${process.cwd()}/tmp/${subDirectory}`;

      const session = await createSession(
        modelConfig.providerId,
        modelConfig.id,
        batch.id,
        directory,
        starterTemplateId,
      );

      sessionInfos.push({
        sessionId: session.id,
        modelConfig,
        directory,
      });
    }

    res.json({
      success: true,
      data: {
        batchId: batch.id,
        sessions: sessionInfos.map((s) => ({
          id: s.sessionId,
          modelConfig: s.modelConfig,
          directory: s.directory,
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
      data: batch,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

export default router;
