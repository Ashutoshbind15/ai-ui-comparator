import { Router } from "express";
import { getProviders } from "../utils";
import { opencodeClient } from "../lib";
import { getPortSnapshot } from "../dev-server-registry";
import { listStarterTemplates, toPublicStarterTemplate } from "../starters";

const router: Router = Router();

router.get("/modelconfigs", async (req, res) => {
  const providersData = await getProviders(opencodeClient);
  if (!providersData) {
    return res
      .status(500)
      .json({ success: false, error: "Failed to get providers" });
  }
  const response: {
    id: string;
    modelName: string;
    providerId: string;
    providerName: string;
  }[] = [];
  const providers = providersData.providers;
  for (const provider of providers) {
    const providerId = provider.id;
    const providerName = provider.name;
    const models = Object.values(provider.models);
    for (const model of models) {
      response.push({
        id: model.id,
        modelName: model.name,
        providerId,
        providerName,
      });
    }
  }
  res.json({
    success: true,
    data: response,
  });
});

router.get("/ports/available", async (req, res) => {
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
