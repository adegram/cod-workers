import { withDb } from "./cli.ts";
import { setUpAdmin, setUpParish } from "./setup.ts";

const {
  HEAD_PASTOR_PHONE: pastorPhone,
  HEAD_PASTOR_EMAIL: pastorEmail,
  ADMIN_NAME: adminName,
  ADMIN_PHONE: adminPhone,
  ADMIN_EMAIL: adminEmail,
} = process.env;
if (!pastorPhone) throw new Error("Set HEAD_PASTOR_PHONE (and optionally HEAD_PASTOR_EMAIL).");
if (!adminName || !adminPhone) {
  throw new Error("Set ADMIN_NAME and ADMIN_PHONE (and optionally ADMIN_EMAIL).");
}
await withDb((db) =>
  db.transaction(async (tx) => {
    await setUpParish(tx, { phone: pastorPhone, email: pastorEmail || undefined });
    await setUpAdmin(tx, { name: adminName, phone: adminPhone, email: adminEmail || undefined });
  }),
);
console.log("Departments, head pastor and admin are in place.");
