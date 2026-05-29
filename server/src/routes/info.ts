import { Router } from "express";
import { getPortSnapshot } from "../dev-server-registry";
import { listStarterTemplates, toPublicStarterTemplate } from "../starters";
import { getModels, getSupportedThinkingLevels } from "@earendil-works/pi-ai";

const router: Router = Router();

const OPENROUTER_PROVIDER_ID = "openrouter";

router.get("/modelconfigs", (_req, res) => {
  const models = getModels(OPENROUTER_PROVIDER_ID);

  const response = models.map((model) => ({
    id: model.id,
    modelName: model.name,
    providerId: OPENROUTER_PROVIDER_ID,
    providerName: OPENROUTER_PROVIDER_ID,
    supportsReasoning: model.reasoning,
    supportsXhigh: getSupportedThinkingLevels(model).includes("xhigh"),
  }));

  res.json({
    success: true,
    data: response,
  });
});

router.get("/ports/available", async (_req, res) => {
  try {
    const status = await getPortSnapshot();
    res.json({ success: true, data: status });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    res.status(500).json({ success: false, error: errorMessage });
  }
});

router.get("/starters", (_req, res) => {
  res.json({
    success: true,
    data: listStarterTemplates().map(toPublicStarterTemplate),
  });
});

export default router;
