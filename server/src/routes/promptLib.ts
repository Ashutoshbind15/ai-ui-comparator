import { Router } from "express";
import {
  getPromptLibEntries,
  createPromptWithLibEntry,
  updatePromptInLib,
  removePromptFromLib,
} from "../data/access";
import { parseWithSchema } from "../validation/http";
import {
  promptLibLibraryIdParamsSchema,
  promptLibPromptIdParamsSchema,
  promptLibUpsertBodySchema,
} from "../validation/schemas";

const router: Router = Router();

router.get("/prompt-lib", async (req, res) => {
  try {
    const list = await getPromptLibEntries();
    res.json({
      success: true,
      data: list,
    });
  } catch (error) {
    console.log(error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

router.post("/prompt-lib", async (req, res) => {
  const body = parseWithSchema(promptLibUpsertBodySchema, req.body, res);
  if (!body) return;
  const { title, description } = body;

  try {
    const row = await createPromptWithLibEntry(title, description);
    res.status(201).json({
      success: true,
      data: row,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

router.put("/prompt-lib/:promptId", async (req, res) => {
  const params = parseWithSchema(promptLibPromptIdParamsSchema, req.params, res);
  if (!params) return;
  const promptId = params.promptId;

  const body = parseWithSchema(promptLibUpsertBodySchema, req.body, res);
  if (!body) return;
  const { title, description } = body;

  try {
    const row = await updatePromptInLib(promptId, title, description);
    res.json({
      success: true,
      data: row,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    if (errorMessage === "Prompt is not in your library") {
      return res.status(404).json({ success: false, error: errorMessage });
    }
    res.status(500).json({ success: false, error: errorMessage });
  }
});

router.delete("/prompt-lib/:libraryId", async (req, res) => {
  const params = parseWithSchema(
    promptLibLibraryIdParamsSchema,
    req.params,
    res,
  );
  if (!params) return;
  const libraryId = params.libraryId;

  try {
    const removed = await removePromptFromLib(libraryId);
    if (!removed) {
      return res
        .status(404)
        .json({ success: false, error: "Library entry not found" });
    }
    res.json({ success: true });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

export default router;
