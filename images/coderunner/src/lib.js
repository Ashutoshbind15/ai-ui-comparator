import { createOpencode } from "@opencode-ai/sdk";

export const opencode = await createOpencode({
  hostname: "127.0.0.1",
  port: 4096,
  config: {
    permission: {
      edit: "allow",
      bash: {
        "pnpm run lint": "allow",
        "pnpm run build": "allow",
        "*": "deny",
      },
      webfetch: "allow",
    },
  },
});

console.log(`Opencode Server running at ${opencode.server.url}`);
