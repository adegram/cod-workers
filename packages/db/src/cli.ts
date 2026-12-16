import { createDb, type Db } from "./index.ts";

/** Runs a script against DATABASE_URL and always closes the connection. */
export async function withDb(run: (db: Db) => Promise<void>) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
  const db = createDb(url);
  try {
    await run(db);
  } finally {
    await db.close();
  }
}
