import { formatWorkerCode, normalizePhone, parish } from "@cod/core";
import { eq, sql } from "drizzle-orm";
import { type DbOrTx, departments, users } from "./index.ts";

export async function nextWorkerCode(db: DbOrTx): Promise<string> {
  const result = await db.execute<{ n: string }>(sql`select nextval('worker_code_seq') as n`);
  return formatWorkerCode(Number(result.rows[0]!.n));
}

/** Creates the departments and the head pastor. Safe to run again. */
export async function setUpParish(db: DbOrTx, pastor: { phone: string; email?: string }) {
  const phone = normalizePhone(pastor.phone);
  if (!phone) throw new Error("HEAD_PASTOR_PHONE is not a valid Nigerian mobile number.");

  await db
    .insert(departments)
    .values(parish.departments.map((name) => ({ name })))
    .onConflictDoNothing();

  const existing = await db.$count(users, eq(users.role, "head_pastor"));
  if (existing > 0) return;
  await db.insert(users).values({
    workerCode: await nextWorkerCode(db),
    name: parish.headPastorName,
    phoneNumber: phone,
    email: pastor.email?.toLowerCase(),
    role: "head_pastor",
    status: "active",
    approvedAt: new Date(),
  });
}
