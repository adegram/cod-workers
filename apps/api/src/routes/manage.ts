import {
  addWorkerSchema,
  canEditWorker,
  type DepartmentRow,
  departmentSchema,
  editWorkerSchema,
  idParamSchema,
  workerListSchema,
  type WorkerRow,
  workerStatusSchema,
} from "@cod/core";
import { accounts, departments, sessions, users } from "@cod/db";
import { nextWorkerCode } from "@cod/db/setup";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import type { AppContext, Deps } from "../context.ts";
import { AppError, forbidden, notFound, violates } from "../errors.ts";
import { requireActive, requireRole, requireSession } from "../middleware/access.ts";
import { validate } from "../validate.ts";

/** Turns a broken database rule into something the admin can act on. */
function explain(error: unknown): never {
  const taken = violates(error, "unique");
  if (taken?.includes("email")) {
    throw new AppError(409, "email_taken", "Another worker already uses that email address");
  }
  if (taken?.includes("phone")) {
    throw new AppError(409, "phone_taken", "Another worker already uses that phone number");
  }
  if (violates(error, "foreign_key")) throw notFound("Department");
  throw error;
}

/** Workers and departments, for admins and the head pastor. */
export function manageRoutes(deps: Deps) {
  const { db, env, now } = deps;
  const admins = [
    requireSession(deps),
    requireActive,
    requireRole("admin", "head_pastor"),
  ] as const;
  const hod = alias(users, "hod");

  return new Hono<AppContext>()
    .get("/workers", ...admins, validate("query", workerListSchema), async (c) => {
      const { q, departmentId, status } = c.req.valid("query");
      const contains = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
      const rows = await db
        .select({
          id: users.id,
          fullName: users.name,
          workerCode: users.workerCode,
          phone: users.phoneNumber,
          whatsapp: users.whatsapp,
          email: users.email,
          position: users.position,
          role: users.role,
          status: users.status,
          department: { id: departments.id, name: departments.name },
        })
        .from(users)
        .leftJoin(departments, eq(departments.id, users.departmentId))
        .where(
          and(
            eq(users.status, status),
            departmentId ? eq(users.departmentId, departmentId) : undefined,
            q ? or(ilike(users.name, contains), ilike(users.workerCode, contains)) : undefined,
          ),
        )
        .orderBy(asc(users.name));
      return c.json(rows satisfies WorkerRow[]);
    })

    .post("/workers", ...admins, validate("json", addWorkerSchema), async (c) => {
      const { fullName, phone, email, whatsapp, departmentId, position } = c.req.valid("json");
      const workerCode = await db
        .transaction(async (tx) => {
          const code = await nextWorkerCode(tx);
          await tx.insert(users).values({
            name: fullName,
            phoneNumber: phone,
            email,
            whatsapp,
            departmentId,
            position,
            status: "active",
            workerCode: code,
            consentedAt: now(),
            approvedBy: c.get("user").id,
            approvedAt: now(),
          });
          return code;
        })
        .catch(explain);
      return c.json({ workerCode }, 201);
    })

    .put(
      "/workers/:id",
      ...admins,
      validate("param", idParamSchema),
      validate("json", editWorkerSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const { fullName, phone, email, whatsapp, departmentId, position } = c.req.valid("json");
        await db
          .transaction(async (tx) => {
            const [person] = await tx.select().from(users).where(eq(users.id, id)).for("update");
            if (!person || !["active", "inactive"].includes(person.status)) {
              throw notFound("Worker");
            }
            if (!canEditWorker(c.get("user"), person)) throw forbidden();
            const newPhone = person.phoneNumber !== phone;
            const newEmail = person.email !== (email ?? null);
            await tx
              .update(users)
              .set({
                name: fullName,
                phoneNumber: phone,
                phoneNumberVerified: person.phoneNumberVerified && !newPhone,
                email: email ?? null,
                emailVerified: person.emailVerified && !newEmail,
                whatsapp: whatsapp ?? null,
                departmentId,
                position: position ?? null,
              })
              .where(eq(users.id, id));
            // Whoever held the old phone or Google account shouldn't stay signed in.
            if (newEmail) await tx.delete(accounts).where(eq(accounts.userId, id));
            if (newPhone || newEmail) await tx.delete(sessions).where(eq(sessions.userId, id));
          })
          .catch(explain);
        return c.json({ ok: true });
      },
    )

    .put(
      "/workers/:id/status",
      ...admins,
      validate("param", idParamSchema),
      validate("json", workerStatusSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const { status } = c.req.valid("json");
        const actor = c.get("user");
        if (id === actor.id) {
          throw new AppError(409, "own_account", "You can't deactivate your own account");
        }
        await db.transaction(async (tx) => {
          const [person] = await tx.select().from(users).where(eq(users.id, id)).for("update");
          if (!person || !["active", "inactive"].includes(person.status)) throw notFound("Worker");
          if (!canEditWorker(actor, person)) throw forbidden();
          if (person.status === status) return;
          if (status === "inactive") {
            await tx.update(users).set({ status, deactivatedAt: now() }).where(eq(users.id, id));
            await tx.delete(sessions).where(eq(sessions.userId, id));
          } else {
            // Approved afresh, so the time away doesn't count as absences.
            await tx
              .update(users)
              .set({ status, deactivatedAt: null, approvedAt: now(), approvedBy: actor.id })
              .where(eq(users.id, id));
          }
        });
        return c.json({ ok: true });
      },
    )

    .get("/departments/manage", ...admins, async (c) => {
      const rows = await db
        .select({
          id: departments.id,
          name: departments.name,
          hod: { id: hod.id, fullName: hod.name },
          workers: sql<number>`(select count(*)::int from ${users} w where w.department_id = ${departments.id} and w.status = 'active')`,
        })
        .from(departments)
        .leftJoin(hod, eq(hod.id, departments.hodUserId))
        .orderBy(asc(departments.name));
      return c.json(
        rows.map((d) => ({
          ...d,
          hod: env.LEADER_ROLES_ENABLED ? d.hod : null,
        })) satisfies DepartmentRow[],
      );
    })

    .post("/departments", ...admins, validate("json", departmentSchema), async (c) => {
      await db.insert(departments).values(c.req.valid("json")).catch(nameTaken);
      return c.json({ ok: true }, 201);
    })

    .put(
      "/departments/:id",
      ...admins,
      validate("param", idParamSchema),
      validate("json", departmentSchema),
      async (c) => {
        const updated = await db
          .update(departments)
          .set(c.req.valid("json"))
          .where(eq(departments.id, c.req.valid("param").id))
          .returning({ id: departments.id })
          .catch(nameTaken);
        if (!updated.length) throw notFound("Department");
        return c.json({ ok: true });
      },
    )

    .delete("/departments/:id", ...admins, validate("param", idParamSchema), async (c) => {
      const deleted = await db
        .delete(departments)
        .where(eq(departments.id, c.req.valid("param").id))
        .returning({ id: departments.id })
        .catch((error) => {
          if (!violates(error, "foreign_key")) throw error;
          throw new AppError(
            409,
            "department_in_use",
            "This department has workers or attendance, so it can't be deleted",
          );
        });
      if (!deleted.length) throw notFound("Department");
      return c.json({ ok: true });
    });
}

function nameTaken(error: unknown): never {
  if (!violates(error, "unique")) throw error;
  throw new AppError(409, "name_taken", "There's already a department with that name");
}
