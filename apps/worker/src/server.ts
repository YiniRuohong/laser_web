import { serve } from "@hono/node-server";

import { loadEnv } from "./env";
import { createApp } from "./index";

const env = loadEnv();
const port = Number(env.PORT ?? "8787");

serve({
  fetch: createApp(env).fetch,
  port,
});

console.log(`[laser-api] listening on :${port}`);
