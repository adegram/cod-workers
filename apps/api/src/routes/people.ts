import {
  approveSchema,
  canChangeRole,
  idParamSchema,
  isAdmin,
  type Me,
  type PendingWorker,
  setHodSchema,
  setRoleSchema,
} from "@cod/core";
import { departments, users } from "@cod/db";
import { nextWorkerCode } from "@cod/db/setup";
import { and, asc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import type { AppContext, CurrentUser, Deps } from "../context.ts";
import { AppError, forbidden, notFound } from "../errors.ts";
import {
  departmentScope,
  requireActive,
  requireLeader,
  requireRole,
  requireSession,
} from "../middleware/access.ts";
import { validate } from "../validate.ts";

const department = { id: departments.id, name: departments.name };

/** Pending people this leader may see: all for admins, their own departments for HODs. */
const pendingFor = (user: CurrentUser) => {
  const scope = departmentScope(user);
  return and(
    eq(users.status, "pending"),
    scope === "all" ? undefined : inArray(users.departmentId, scope),
  );
};

export function peopleRoutes(deps: Deps) {
  const { db, env } = deps;
  const session = requireSession(deps);

  return (
    new Hono<AppContext>()
      // Public: the sign-up form needs the list.
      .get("/departments", async (c) =>
        c.json(await db.select(department).from(departments).orderBy(asc(departments.name))),
      )

      .get("/me", session, async (c) => {
        const { id, hodOf } = c.get("user");
        const [row] = await db
          .select({
            id: users.id,
            fullName: users.name,
            workerCode: users.workerCode,
            phone: users.phoneNumber,
            email: users.email,
            position: users.position,
            role: users.role,
            status: users.status,
            department,
            otherDepartment: users.otherDepartment,
          })
          .from(users)
          .leftJoin(departments, eq(users.departmentId, departments.id))
          .where(eq(users.id, id));
        return c.json({ ...row!, hodOf } satisfies Me);
      })

      .get("/sign-ups", session, requireActive, requireLeader, async (c) => {
        const rows = await db
          .select({
            id: users.id,
            fullName: users.name,
            phone: users.phoneNumber,
            email: users.email,
            position: users.position,
            department,
            otherDepartment: users.otherDepartment,
            createdAt: users.createdAt,
          })
          .from(users)
          .leftJoin(departments, eq(users.departmentId, departments.id))
          .where(pendingFor(c.get("user")))
          .orderBy(asc(users.createdAt));
        return c.json(
          rows.map((r) => ({
            ...r,
            createdAt: r.createdAt.toISOString(),
          })) satisfies PendingWorker[],
        );
      })

      .post(
        "/sign-ups/:id/approve",
        session,
        requireActive,
        requireLeader,
        validate("param", idParamSchema),
        validate("json", approveSchema),
        async (c) => {
          const leader = c.get("user");
          const { id } = c.req.valid("param");
          const { departmentId } = c.req.valid("json");
          // Choosing a department is how people move between them, so it's for admins.
          if (departmentId && !isAdmin(leader.role)) throw forbidden();

          const workerCode = await db.transaction(async (tx) => {
            const [person] = await tx
              .select({ departmentId: users.departmentId })
              .from(users)
              .where(and(eq(users.id, id), pendingFor(leader)))
              .for("update");
            if (!person) throw notFound("Sign-up");

            const target = departmentId ?? person.departmentId;
            if (!target) {
              throw new AppError(
                400,
                "needs_department",
                "Choose a department for this worker first",
              );
            }
            if (!(await tx.$count(departments, eq(departments.id, target)))) {
              throw notFound("Department");
            }
            const code = await nextWorkerCode(tx);
            await tx
              .update(users)
              .set({
                status: "active",
                workerCode: code,
                departmentId: target,
                otherDepartment: null,
                approvedBy: leader.id,
                approvedAt: new Date(),
              })
              .where(eq(users.id, id));
            return code;
          });
          return c.json({ workerCode });
        },
      )

      .post(
        "/sign-ups/:id/decline",
        session,
        requireActive,
        requireLeader,
        validate("param", idParamSchema),
        async (c) => {
          const updated = await db
            .update(users)
            .set({ status: "declined" })
            .where(and(eq(users.id, c.req.valid("param").id), pendingFor(c.get("user"))))
            .returning({ id: users.id });
          if (!updated.length) throw notFound("Sign-up");
          return c.json({ ok: true });
        },
      )

      .put(
        "/departments/:id/hod",
        session,
        requireActive,
        requireRole("head_pastor"),
        validate("param", idParamSchema),
        validate("json", setHodSchema),
        async (c) => {
          if (!env.LEADER_ROLES_ENABLED) throw forbidden();
          const { userId } = c.req.valid("json");
          if (
            userId &&
            !(await db.$count(users, and(eq(users.id, userId), eq(users.status, "active"))))
          ) {
            throw notFound("Worker");
          }
          const updated = await db
            .update(departments)
            .set({ hodUserId: userId })
            .where(eq(departments.id, c.req.valid("param").id))
            .returning({ id: departments.id });
          if (!updated.length) throw notFound("Department");
          return c.json({ ok: true });
        },
      )

      .put(
        "/workers/:id/role",
        session,
        requireActive,
        requireRole("admin", "head_pastor"),
        validate("param", idParamSchema),
        validate("json", setRoleSchema),
        async (c) => {
          const { id } = c.req.valid("param");
          const { role } = c.req.valid("json");
          await db.transaction(async (tx) => {
            const [person] = await tx
              .select({ role: users.role })
              .from(users)
              .where(and(eq(users.id, id), eq(users.status, "active")))
              .for("update");
            if (!person) throw notFound("Worker");
            // With leader roles off, the head pastor can't give out admin access either.
            const actor = env.LEADER_ROLES_ENABLED ? c.get("user").role : "admin";
            if (!canChangeRole(actor, person.role, role)) throw forbidden();
            await tx.update(users).set({ role }).where(eq(users.id, id));
          });
          return c.json({ ok: true });
        },
      )
  );
}
