import { formatWorkerCode, normalizePhone, parish } from "@cod/core";
import { eq, sql } from "drizzle-orm";
import { type DbOrTx, departments, users } from "./index.ts";

export async function nextWorkerCode(db: DbOrTx): Promise<string> {
  const result = await db.execute<{ n: string }>(sql`select nextval('worker_code_seq') as n`);
  return formatWorkerCode(Number(result.rows[0]!.n));
}

type Leader = { phone: string; email?: string };

/** Creates the departments and the head pastor. Safe to run again. */
export async function setUpParish(db: DbOrTx, pastor: Leader) {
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

/**
 * Gives one person admin access. If that phone number already has an account, it becomes
 * the admin's, so this also works for someone who signed up first. Safe to run again.
 */
export async function setUpAdmin(db: DbOrTx, admin: Leader & { name: string }) {
  const phone = normalizePhone(admin.phone);
  if (!phone) throw new Error("ADMIN_PHONE is not a valid Nigerian mobile number.");
  const [existing] = await db.select().from(users).where(eq(users.phoneNumber, phone));
  if (existing?.role === "head_pastor") {
    throw new Error("ADMIN_PHONE is the head pastor's number. The admin needs their own.");
  }
  const access = {
    role: "admin" as const,
    status: "active" as const,
    deactivatedAt: null,
    workerCode: existing?.workerCode ?? (await nextWorkerCode(db)),
    approvedAt: existing?.approvedAt ?? new Date(),
  };
  if (existing) {
    await db.update(users).set(access).where(eq(users.id, existing.id));
  } else {
    await db.insert(users).values({
      ...access,
      name: admin.name,
      phoneNumber: phone,
      email: admin.email?.toLowerCase(),
    });
  }
}
