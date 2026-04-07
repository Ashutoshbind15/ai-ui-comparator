import { createOpencodeClient } from "@opencode-ai/sdk";
import { Agent } from "undici";

// Create an Undici agent with no body/headers timeout so long-running SDK calls
// (SSE streams, etc.) aren't cut off by Node.js's default 5-minute bodyTimeout.
const noTimeoutAgent = new Agent({
  bodyTimeout: 0,
  headersTimeout: 0,
});

const noTimeoutFetch: typeof globalThis.fetch = (input, init) => {
  return globalThis.fetch(input, {
    ...init,
    // @ts-expect-error — Undici dispatcher option, not in the standard types
    dispatcher: noTimeoutAgent,
  });
};

export const opencodeClient = createOpencodeClient({
  baseUrl: "http://localhost:4096",
  fetch: noTimeoutFetch,
});
