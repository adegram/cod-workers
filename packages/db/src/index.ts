import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.ts";

export * from "./schema.ts";
export { schema };

export function createDb(url: string) {
  const pool = new Pool({ connectionString: url });
  return Object.assign(drizzle(pool, { schema }), { close: () => pool.end() });
}

export type Db = ReturnType<typeof createDb>;
/** A database or an open transaction. */
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
