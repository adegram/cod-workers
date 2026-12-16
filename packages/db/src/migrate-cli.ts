import { withDb } from "./cli.ts";
import { runMigrations } from "./migrate.ts";

await withDb(runMigrations);
console.log("Migrations applied.");
