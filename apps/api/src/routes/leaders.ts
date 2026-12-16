import {
  decideExcuseSchema,
  type DepartmentAttendance,
  type ExcuseRow,
  FOLLOW_UP_AFTER,
  type FollowUp,
  followUpSchema,
  formatTime,
  fromLocal,
  idParamSchema,
  isPresent,
  localDate,
  missedInARow,
  type Outcome,
  type Overview,
  reportSchema,
  serviceQuerySchema,
} from "@cod/core";
import { departments, excuses, followUps, services, users } from "@cod/db";
import { and, asc, desc, eq, gte, inArray, lte, ne, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { toService } from "../attendance.ts";
import type { AppContext, Deps } from "../context.ts";
import { AppError, forbidden, notFound } from "../errors.ts";
import {
  departmentScope,
  requireActive,
  requireLeader,
  requireSession,
} from "../middleware/access.ts";
import { type Entry, groupBy, loadRoster, type Scope, sundaysOf, totalsOf } from "../roster.ts";
import { validate } from "../validate.ts";

const DAY = 24 * 60 * 60 * 1000;
/** How far back runs of absences are traced. */
const LOOK_BACK = 26 * 7 * DAY;
const everything = { from: new Date(0), to: new Date("9999-01-01") };

/**
 * What HODs and admins see. Every query takes the caller's departmentScope, so an HOD
 * only ever gets their own department.
 */
export function leaderRoutes(deps: Deps) {
  const { db, env, now } = deps;
  const leaders = [requireSession(deps), requireActive, requireLeader] as const;
  const hod = alias(users, "hod");

  /** The chosen service, or the latest to open. */
  const pickService = async (id: string | undefined, at: Date) => {
    const [service] = await db
      .select()
      .from(services)
      .where(and(lte(services.opensAt, at), id ? eq(services.id, id) : undefined))
      .orderBy(desc(services.startsAt))
      .limit(1);
    if (id && !service) throw notFound("Service");
    return service ?? null;
  };

  const departmentsIn = async (scope: Scope) => {
    const rows = await db
      .select({ id: departments.id, name: departments.name, hod: hod.name })
      .from(departments)
      .leftJoin(hod, eq(hod.id, departments.hodUserId))
      .where(scope === "all" ? undefined : inArray(departments.id, scope))
      .orderBy(asc(departments.name));
    return env.LEADER_ROLES_ENABLED ? rows : rows.map((d) => ({ ...d, hod: null }));
  };

  /** Each person's run of missed Sundays, up to now. */
  const missedRuns = async (scope: Scope, at: Date) => {
    const entries = await loadRoster(db, at, {
      from: new Date(at.getTime() - LOOK_BACK),
      to: at,
      scope,
    });
    return new Map(
      [...groupBy(entries, (e) => e.person.id)].map(([id, mine]) => [
        id,
        { entries: mine, run: missedInARow(sundaysOf(mine)) },
      ]),
    );
  };

  return (
    new Hono<AppContext>()
      .get("/dashboard/overview", ...leaders, validate("query", serviceQuerySchema), async (c) => {
        const at = now();
        const scope = departmentScope(c.get("user"));
        const service = await pickService(c.req.valid("query").serviceId, at);
        const choices = await db
          .select({ id: services.id, name: services.name, startsAt: services.startsAt })
          .from(services)
          .where(lte(services.opensAt, at))
          .orderBy(desc(services.startsAt))
          .limit(60);
        const series = service
          ? (
              await db
                .select({ id: services.id, startsAt: services.startsAt })
                .from(services)
                .where(
                  and(eq(services.name, service.name), lte(services.startsAt, service.startsAt)),
                )
                .orderBy(desc(services.startsAt))
                .limit(8)
            ).reverse()
          : [];
        const entries = series.length
          ? await loadRoster(db, at, { ...everything, scope, serviceIds: series.map((s) => s.id) })
          : [];
        const byService = groupBy(entries, (e) => e.service.id);
        const chosen = service ? (byService.get(service.id) ?? []) : [];
        const totals = totalsOf(chosen);
        const trend = series.map((s) => ({
          id: s.id,
          startsAt: s.startsAt.toISOString(),
          percent: totalsOf(byService.get(s.id) ?? []).percent,
        }));
        const before = trend.at(-2)?.percent ?? null;

        return c.json({
          service: service && toService(service, at),
          services: choices.map((s) => ({ ...s, startsAt: s.startsAt.toISOString() })),
          totals,
          change: before === null || totals.percent === null ? null : totals.percent - before,
          departments: (await departmentsIn(scope))
            .map((d) => ({ ...d, ...totalsOf(chosen.filter((e) => e.departmentId === d.id)) }))
            .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1) || a.name.localeCompare(b.name)),
          trend,
        } satisfies Overview);
      })

      .get(
        "/departments/:id/attendance",
        ...leaders,
        validate("param", idParamSchema),
        validate("query", serviceQuerySchema),
        async (c) => {
          const at = now();
          const { id } = c.req.valid("param");
          const allowed = departmentScope(c.get("user"));
          if (allowed !== "all" && !allowed.includes(id)) throw forbidden();
          const [department] = await departmentsIn([id]);
          if (!department) throw notFound("Department");

          const service = await pickService(c.req.valid("query").serviceId, at);
          const entries = service
            ? await loadRoster(db, at, { ...everything, scope: [id], serviceIds: [service.id] })
            : [];
          const runs = await missedRuns([id], at);
          const order: Outcome[] = ["absent", "waiting", "excused", "late", "on_time"];
          return c.json({
            department,
            service: service && toService(service, at),
            totals: totalsOf(entries),
            workers: entries
              .sort((a, b) => order.indexOf(a.outcome) - order.indexOf(b.outcome))
              .map((e) => ({
                id: e.person.id,
                fullName: e.person.name,
                position: e.person.position,
                phone: e.person.phoneNumber,
                outcome: e.outcome,
                checkedInAt: e.attendance?.checkedInAt.toISOString() ?? null,
                reason: isPresent(e.outcome) ? null : (e.excuse?.reason ?? null),
                missedInARow: runs.get(e.person.id)?.run.length ?? 0,
              })),
          } satisfies DepartmentAttendance);
        },
      )

      .get("/follow-ups", ...leaders, async (c) => {
        const at = now();
        const runs = await missedRuns(departmentScope(c.get("user")), at);
        const due = [...runs.values()].filter(
          (r) => r.run.length >= FOLLOW_UP_AFTER && r.entries[0]!.person.status === "active",
        );
        if (!due.length) return c.json([] satisfies FollowUp[]);
        const contacts = await db
          .select({
            userId: followUps.userId,
            at: followUps.contactedAt,
            note: followUps.note,
            by: users.name,
          })
          .from(followUps)
          .innerJoin(users, eq(users.id, followUps.contactedBy))
          .where(
            inArray(
              followUps.userId,
              due.map((r) => r.entries[0]!.person.id),
            ),
          )
          .orderBy(desc(followUps.contactedAt));

        const rows = due.map(({ entries, run }): FollowUp => {
          const { person } = entries[0]!;
          const began = fromLocal(run[0]!.date, "00:00");
          const contact = contacts.find((f) => f.userId === person.id && f.at >= began);
          return {
            id: person.id,
            fullName: person.name,
            department: person.department,
            phone: person.phoneNumber,
            whatsapp: person.whatsapp ?? person.phoneNumber,
            missed: run.length,
            lastSeen:
              entries.findLast((e) => e.attendance)?.attendance?.checkedInAt.toISOString() ?? null,
            contacted: contact
              ? { at: contact.at.toISOString(), by: contact.by, note: contact.note }
              : null,
          };
        });
        return c.json(
          rows.sort((a, b) => Number(!!a.contacted) - Number(!!b.contacted) || b.missed - a.missed),
        );
      })

      .post("/follow-ups", ...leaders, validate("json", followUpSchema), async (c) => {
        const { userId, note } = c.req.valid("json");
        const scope = departmentScope(c.get("user"));
        const [person] = await db
          .select({ id: users.id })
          .from(users)
          .where(
            and(
              eq(users.id, userId),
              eq(users.status, "active"),
              scope === "all" ? undefined : inArray(users.departmentId, scope),
            ),
          );
        if (!person) throw notFound("Worker");
        await db.insert(followUps).values({
          userId,
          contactedBy: c.get("user").id,
          contactedAt: now(),
          note: note || null,
        });
        return c.json({ ok: true }, 201);
      })

      /** Waiting first, then those decided for services in the last month. */
      .get("/excuses", ...leaders, async (c) => {
        const user = c.get("user");
        const scope = departmentScope(user);
        const rows = await db
          .select({
            excuse: excuses,
            service: services,
            person: { id: users.id, fullName: users.name, department: departments.name },
          })
          .from(excuses)
          .innerJoin(services, eq(services.id, excuses.serviceId))
          .innerJoin(users, eq(users.id, excuses.userId))
          .leftJoin(departments, eq(departments.id, users.departmentId))
          .where(
            and(
              scope === "all" ? undefined : inArray(users.departmentId, scope),
              or(
                eq(excuses.status, "pending"),
                gte(services.startsAt, new Date(now().getTime() - 31 * DAY)),
              ),
            ),
          )
          .orderBy(asc(excuses.status), asc(services.startsAt), asc(users.name));
        return c.json(
          rows.map(({ excuse, service, person }) => ({
            id: excuse.id,
            reason: excuse.reason,
            status: excuse.status,
            sentAt: excuse.createdAt.toISOString(),
            service: { name: service.name, startsAt: service.startsAt.toISOString() },
            worker: person,
            mine: person.id === user.id,
          })) satisfies ExcuseRow[],
        );
      })

      .patch(
        "/excuses/:id",
        ...leaders,
        validate("param", idParamSchema),
        validate("json", decideExcuseSchema),
        async (c) => {
          const user = c.get("user");
          const scope = departmentScope(user);
          const { id } = c.req.valid("param");
          const [excuse] = await db
            .select({ userId: excuses.userId })
            .from(excuses)
            .innerJoin(users, eq(users.id, excuses.userId))
            .where(
              and(
                eq(excuses.id, id),
                scope === "all" ? undefined : inArray(users.departmentId, scope),
              ),
            );
          if (!excuse) throw notFound("Excuse");
          if (excuse.userId === user.id) {
            throw new AppError(403, "own_excuse", "Someone else has to decide your own excuse");
          }
          await db
            .update(excuses)
            .set({ status: c.req.valid("json").status, decidedBy: user.id, decidedAt: now() })
            .where(and(eq(excuses.id, id), ne(excuses.userId, user.id)));
          return c.json({ ok: true });
        },
      )

      .get("/reports/attendance.csv", ...leaders, validate("query", reportSchema), async (c) => {
        const { from, to } = c.req.valid("query");
        const names = new Map((await departmentsIn("all")).map((d) => [d.id, d.name]));
        const entries = await loadRoster(db, now(), {
          from: fromLocal(from, "00:00"),
          to: new Date(fromLocal(to, "00:00").getTime() + DAY - 1),
          scope: departmentScope(c.get("user")),
        });
        c.header("content-type", "text/csv; charset=utf-8");
        c.header("content-disposition", `attachment; filename="attendance-${from}-to-${to}.csv"`);
        c.header("cache-control", "no-store");
        return c.body(toCsv(entries, names));
      })
  );
}

const outcomes: Record<Outcome, string> = {
  on_time: "On time",
  late: "Late",
  absent: "Absent",
  excused: "Excused",
  waiting: "Not yet signed in",
};

function toCsv(entries: Entry[], names: Map<string, string>): string {
  const rows = entries
    .sort((a, b) => a.service.startsAt.getTime() - b.service.startsAt.getTime())
    .map((e) => [
      localDate(e.service.startsAt),
      e.service.name,
      e.person.workerCode,
      e.person.name,
      e.departmentId && names.get(e.departmentId),
      outcomes[e.outcome],
      e.attendance && formatTime(e.attendance.checkedInAt),
      e.attendance && (e.attendance.method === "qr" ? "QR" : "Usher"),
      e.excuse?.reason,
    ]);
  const header = [
    "Date",
    "Service",
    "Worker ID",
    "Name",
    "Department",
    "Status",
    "Signed in",
    "Method",
    "Excuse",
  ];
  // The mark at the start makes Excel read accented names correctly.
  return `﻿${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** Quoted, and with formulas defused: a spreadsheet would run a name starting with "=". */
function csvCell(value: string | null | undefined): string {
  const text = value ?? "";
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}
