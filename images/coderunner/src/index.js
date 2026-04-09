import { opencode } from "./lib.js";

const providers = await opencode.client.config.providers();
console.log(JSON.stringify(providers.data.providers, null, 2));

opencode.server.close();
process.exit(0);
