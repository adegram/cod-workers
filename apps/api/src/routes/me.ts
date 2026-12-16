import {
  fromLocal,
  isPresent,
  localDate,
  type MyRecord,
  parish,
  percent,
  recordPeriodSchema,
  sendExcuseSchema,
  sundaysInYear,
  type UpcomingService,
} from "@cod/core";
import { excuses, services } from "@cod/db";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { Hono } from "hono";
import { findAttendance, toService } from "../attendance.ts";
import type { AppContext, Deps } from "../context.ts";
import { AppError, notFound } from "../errors.ts";
import { requireActive, requireSession } from "../middleware/access.ts";
import { loadRoster, sundaysOf, totalsOf } from "../roster.ts";
import { validate } from "../validate.ts";

/** A worker's own record and excuses. Everything here is about the caller. */
export function myRoutes(deps: Deps) {
  const { db, now } = deps;
  const active = [requireSession(deps), requireActive] as const;

  return (
    new Hono<AppContext>()
      .get("/me/attendance", ...active, validate("query", recordPeriodSchema), async (c) => {
        const at = now();
        const today = localDate(at);
        const year = today.slice(0, 4);
        const { period } = c.req.valid("query");

        const threeMonthsAgo = new Date(fromLocal(today, "00:00"));
        threeMonthsAgo.setUTCMonth(threeMonthsAgo.getUTCMonth() - 3);
        const startOfYear = fromLocal(`${year}-01-01`, "00:00");
        // Services still open don't count against anyone yet.
        const entries = (
          await loadRoster(db, at, {
            from: startOfYear < threeMonthsAgo ? startOfYear : threeMonthsAgo,
            to: new Date(at.getTime() + 24 * 60 * 60 * 1000),
            userId: c.get("user").id,
            scope: "all",
          })
        ).filter((e) => e.outcome !== "waiting");

        const from = period === "year" ? startOfYear : threeMonthsAgo;
        const shown = entries.filter((e) => e.service.startsAt >= from);
        const totals = totalsOf(shown);
        const month = totalsOf(
          entries.filter((e) => localDate(e.service.startsAt).startsWith(today.slice(0, 7))),
        );
        return c.json({
          attended:
            period === "year"
              ? sundaysOf(shown).filter((s) => s.result === "attended").length
              : totals.present,
          outOf: period === "year" ? sundaysInYear(Number(year)) : totals.expected,
          late: totals.late,
          excused: totals.excused,
          onTimePercent: percent(totals.onTime, totals.present),
          month: {
            name: new Intl.DateTimeFormat("en-GB", {
              month: "long",
              timeZone: parish.timezone,
            }).format(at),
            attended: month.present,
            outOf: month.expected,
          },
          services: shown.reverse().map((e) => ({
            id: e.service.id,
            name: e.service.name,
            startsAt: e.service.startsAt.toISOString(),
            outcome: e.outcome,
            checkedInAt: e.attendance?.checkedInAt.toISOString() ?? null,
            method: e.attendance?.method ?? null,
            reason: isPresent(e.outcome) ? null : (e.excuse?.reason ?? null),
          })),
        } satisfies MyRecord);
      })

      .get("/me/upcoming", ...active, async (c) => {
        const at = now();
        const rows = await db
          .select({ service: services, excuse: excuses })
          .from(services)
          .leftJoin(
            excuses,
            and(eq(excuses.serviceId, services.id), eq(excuses.userId, c.get("user").id)),
          )
          .where(gt(services.startsAt, at))
          .orderBy(asc(services.startsAt))
          .limit(10);
        return c.json(
          rows.map(({ service, excuse }) => ({
            ...toService(service, at),
            excuse: excuse && { reason: excuse.reason, status: excuse.status },
          })) satisfies UpcomingService[],
        );
      })

      /** Sending again changes the reason, until someone has decided. */
      .post("/excuses", ...active, validate("json", sendExcuseSchema), async (c) => {
        const { serviceId, reason } = c.req.valid("json");
        const userId = c.get("user").id;
        const [service] = await db.select().from(services).where(eq(services.id, serviceId));
        if (!service) throw notFound("Service");
        if (service.startsAt <= now()) {
          throw new AppError(409, "too_late", "This service has started. Please speak to your HOD");
        }
        if (await findAttendance(db, serviceId, userId)) {
          throw new AppError(409, "already_signed_in", "You're already signed in to this service");
        }
        const saved = await db
          .insert(excuses)
          .values({ serviceId, userId, reason })
          .onConflictDoUpdate({
            target: [excuses.serviceId, excuses.userId],
            set: { reason },
            setWhere: sql`${excuses.status} = 'pending'`,
          })
          .returning({ id: excuses.id });
        if (!saved.length) {
          throw new AppError(409, "already_decided", "Your excuse has already been decided");
        }
        return c.json({ ok: true }, 201);
      })
  );
}
