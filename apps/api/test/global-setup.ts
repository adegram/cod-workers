import { createDb } from "@cod/db";
import { runMigrations } from "@cod/db/migrate";
import { sql } from "drizzle-orm";
import { testDatabaseUrl } from "./config.ts";

/** Rebuilds the test database from the migrations before each run. */
export default async function setup() {
  const url = new URL(testDatabaseUrl);
  const name = url.pathname.slice(1);
  if (!name.endsWith("_test"))
    throw new Error(`Refusing to wipe "${name}": name must end in _test`);

  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const admin = createDb(adminUrl.href);
  await admin.execute(sql`drop database if exists ${sql.identifier(name)} with (force)`);
  await admin.execute(sql`create database ${sql.identifier(name)}`);
  await admin.close();

  const db = createDb(testDatabaseUrl);
  await runMigrations(db);
  await db.close();
}
