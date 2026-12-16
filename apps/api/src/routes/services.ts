import {
  attendanceStatus,
  createServiceSchema,
  idParamSchema,
  type LiveFeed,
  localDate,
  type QrCode,
  serviceTimes,
  type TodayService,
  updateServiceSchema,
} from "@cod/core";
import { createQrToken } from "@cod/core/qr";
import { attendance, departments, services, users } from "@cod/db";
import { and, asc, count, desc, eq, gte, lt, ne } from "drizzle-orm";
import { Hono } from "hono";
import { signedIn, toService } from "../attendance.ts";
import type { AppContext, Deps } from "../context.ts";
import { AppError, notFound, violates } from "../errors.ts";
import { requireActive, requireRole, requireSession } from "../middleware/access.ts";
import { validate } from "../validate.ts";

const DAY = 24 * 60 * 60 * 1000;

export function serviceRoutes(deps: Deps) {
  const { db, env, now } = deps;
  const active = [requireSession(deps), requireActive] as const;
  const admins = requireRole("admin", "head_pastor");
  const door = requireRole("usher", "admin", "head_pastor");

  const findService = async (id: string) => {
    const [service] = await db.select().from(services).where(eq(services.id, id));
    if (!service) throw notFound("Service");
    return service;
  };

  return (
    new Hono<AppContext>()
      .get("/today", ...active, async (c) => {
        const at = now();
        const rows = await db
          .select({ service: services, mine: attendance })
          .from(services)
          .leftJoin(
            attendance,
            and(eq(attendance.serviceId, services.id), eq(attendance.userId, c.get("user").id)),
          )
          .where(
            and(
              gte(services.startsAt, new Date(at.getTime() - DAY)),
              lt(services.startsAt, new Date(at.getTime() + DAY)),
            ),
          )
          .orderBy(asc(services.startsAt));
        const today = localDate(at);
        return c.json(
          rows
            .filter((r) => localDate(r.service.startsAt) === today)
            .map((r) => ({
              ...toService(r.service, at),
              mine: r.mine && signedIn(r.mine, r.service),
            })) satisfies TodayService[],
        );
      })

      /** The last two weeks and everything to come. */
      .get("/", ...active, admins, async (c) => {
        const at = now();
        const rows = await db
          .select()
          .from(services)
          .where(gte(services.startsAt, new Date(at.getTime() - 14 * DAY)))
          .orderBy(asc(services.startsAt));
        return c.json(rows.map((row) => toService(row, at)));
      })

      .post("/", ...active, admins, validate("json", createServiceSchema), async (c) => {
        const input = c.req.valid("json");
        const rows = await db
          .insert(services)
          .values(
            Array.from({ length: input.weeks }, (_, week) => ({
              name: input.name,
              ...serviceTimes(input, week),
            })),
          )
          .returning();
        return c.json(
          rows.map((row) => toService(row, now())),
          201,
        );
      })

      .put(
        "/:id",
        ...active,
        admins,
        validate("param", idParamSchema),
        validate("json", updateServiceSchema),
        async (c) => {
          const input = c.req.valid("json");
          const updated = await db.transaction(async (tx) => {
            const [row] = await tx
              .update(services)
              .set({ name: input.name, ...serviceTimes(input) })
              .where(eq(services.id, c.req.valid("param").id))
              .returning();
            if (!row) throw notFound("Service");
            // A new cutoff applies to people who have already signed in.
            const people = await tx
              .select()
              .from(attendance)
              .where(eq(attendance.serviceId, row.id));
            for (const person of people) {
              const status = attendanceStatus(person.checkedInAt, row.lateAfter);
              if (status !== person.status) {
                await tx.update(attendance).set({ status }).where(eq(attendance.id, person.id));
              }
            }
            return row;
          });
          return c.json(toService(updated, now()));
        },
      )

      .delete("/:id", ...active, admins, validate("param", idParamSchema), async (c) => {
        const deleted = await db
          .delete(services)
          .where(eq(services.id, c.req.valid("param").id))
          .returning({ id: services.id })
          .catch((error) => {
            if (!violates(error, "foreign_key")) throw error;
            throw new AppError(
              409,
              "service_in_use",
              "This service already has attendance or excuses, so it can't be deleted",
            );
          });
        if (!deleted.length) throw notFound("Service");
        return c.json({ ok: true });
      })

      .get("/:id/qr", ...active, door, validate("param", idParamSchema), async (c) => {
        const at = now();
        const service = toService(await findService(c.req.valid("param").id), at);
        if (service.phase !== "open") {
          throw new AppError(409, "service_not_open", "Sign-in isn't open for this service");
        }
        c.header("cache-control", "no-store");
        return c.json(createQrToken(env.BETTER_AUTH_SECRET, service.id, at) satisfies QrCode);
      })

      .get("/:id/live", ...active, door, validate("param", idParamSchema), async (c) => {
        const service = await findService(c.req.valid("param").id);
        const here = eq(attendance.serviceId, service.id);
        const [expected, totals, recent] = await Promise.all([
          db.$count(users, and(eq(users.status, "active"), ne(users.role, "head_pastor"))),
          db
            .select({ status: attendance.status, n: count() })
            .from(attendance)
            .where(here)
            .groupBy(attendance.status),
          db
            .select({
              row: attendance,
              fullName: users.name,
              workerCode: users.workerCode,
              department: departments.name,
            })
            .from(attendance)
            .innerJoin(users, eq(users.id, attendance.userId))
            .leftJoin(departments, eq(departments.id, attendance.departmentId))
            .where(here)
            .orderBy(desc(attendance.checkedInAt))
            .limit(6),
        ]);
        const total = (status: string) => totals.find((t) => t.status === status)?.n ?? 0;
        return c.json({
          service: toService(service, now()),
          expected,
          onTime: total("on_time"),
          late: total("late"),
          recent: recent.map((r) => ({
            id: r.row.id,
            fullName: r.fullName,
            workerCode: r.workerCode!,
            department: r.department,
            ...signedIn(r.row, service),
          })),
        } satisfies LiveFeed);
      })
  );
}
