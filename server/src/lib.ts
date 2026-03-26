import { createOpencodeClient } from "@opencode-ai/sdk";

export const opencodeClient = createOpencodeClient({
  baseUrl: "http://localhost:4096",
});
