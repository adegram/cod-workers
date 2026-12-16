import { withDb } from "./cli.ts";
import { setUpParish } from "./setup.ts";

const phone = process.env.HEAD_PASTOR_PHONE;
if (!phone) throw new Error("Set HEAD_PASTOR_PHONE (and optionally HEAD_PASTOR_EMAIL).");
await withDb((db) =>
  db.transaction((tx) =>
    setUpParish(tx, { phone, email: process.env.HEAD_PASTOR_EMAIL || undefined }),
  ),
);
console.log("Departments and head pastor are in place.");
