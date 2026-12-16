import { createDb } from "@cod/db";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { loadEnv } from "./env.ts";
import { createSms } from "./sms.ts";

const env = loadEnv();
const db = createDb(env.DATABASE_URL);
const server = serve({ fetch: createApp(env, db, createSms(env)).fetch, port: env.PORT }, (info) =>
  console.log(`API on http://localhost:${info.port}`),
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close(() => void db.close().then(() => process.exit(0))));
}
