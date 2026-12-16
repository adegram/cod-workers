import {
  isPresent,
  localDate,
  type Outcome,
  outcomeOf,
  percent,
  servicePhase,
  type SundayResult,
  sundayResults,
  type Totals,
} from "@cod/core";
import { attendance, type Db, departments, excuses, services, users } from "@cod/db";
import { and, asc, eq, gte, inArray, lte, ne, or } from "drizzle-orm";

type ServiceRow = typeof services.$inferSelect;
export type Person = typeof users.$inferSelect & { department: string | null };
export type Scope = "all" | string[];

export type Entry = {
  person: Person;
  service: ServiceRow;
  /** Their department at the time if they came; their current one if they didn't. */
  departmentId: string | null;
  outcome: Outcome;
  attendance: typeof attendance.$inferSelect | null;
  excuse: typeof excuses.$inferSelect | null;
};

type Filter = {
  from: Date;
  to: Date;
  serviceIds?: string[];
  /** Everyone except the head pastor, or just this person. */
  userId?: string;
  scope: Scope;
};

/**
 * Who was expected at each service that has opened between two moments, and how it went.
 * People aren't expected at services from before they were approved or after they were
 * deactivated. Entries outside `scope` are left out, so callers can't leak them.
 */
export async function loadRoster(db: Db, now: Date, filter: Filter): Promise<Entry[]> {
  const held = await db
    .select()
    .from(services)
    .where(
      and(
        gte(services.startsAt, filter.from),
        lte(services.startsAt, filter.to),
        lte(services.opensAt, now),
        filter.serviceIds && inArray(services.id, filter.serviceIds),
      ),
    )
    .orderBy(asc(services.startsAt));
  if (!held.length || (filter.scope !== "all" && !filter.scope.length)) return [];

  const ids = held.map((s) => s.id);
  const [people, came, excused] = await Promise.all([
    db
      .select({ user: users, department: departments.name })
      .from(users)
      .leftJoin(departments, eq(departments.id, users.departmentId))
      .where(
        and(
          or(eq(users.status, "active"), eq(users.status, "inactive")),
          filter.userId ? eq(users.id, filter.userId) : ne(users.role, "head_pastor"),
        ),
      )
      .orderBy(asc(users.name)),
    db
      .select()
      .from(attendance)
      .where(
        and(
          inArray(attendance.serviceId, ids),
          filter.userId ? eq(attendance.userId, filter.userId) : undefined,
        ),
      ),
    db
      .select()
      .from(excuses)
      .where(
        and(
          inArray(excuses.serviceId, ids),
          filter.userId ? eq(excuses.userId, filter.userId) : undefined,
        ),
      ),
  ]);

  const key = (row: { serviceId: string; userId: string }) => `${row.serviceId} ${row.userId}`;
  const cameBy = new Map(came.map((row) => [key(row), row]));
  const excusedBy = new Map(excused.map((row) => [key(row), row]));

  const entries: Entry[] = [];
  for (const { user, department } of people) {
    for (const service of held) {
      const at = key({ serviceId: service.id, userId: user.id });
      const row = cameBy.get(at) ?? null;
      const excuse = excusedBy.get(at) ?? null;
      const expected =
        (!user.approvedAt || user.approvedAt <= service.closesAt) &&
        (user.status === "active" ||
          (!!user.deactivatedAt && user.deactivatedAt > service.closesAt));
      if (!row && !expected) continue;
      const departmentId = row ? row.departmentId : user.departmentId;
      if (filter.scope !== "all" && (!departmentId || !filter.scope.includes(departmentId))) {
        continue;
      }
      entries.push({
        person: { ...user, department },
        service,
        departmentId,
        outcome: outcomeOf(row?.status, excuse?.status === "approved", servicePhase(service, now)),
        attendance: row,
        excuse,
      });
    }
  }
  return entries;
}

export function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}

export const sundaysOf = (entries: Entry[]): SundayResult[] =>
  sundayResults(entries.map((e) => ({ date: localDate(e.service.startsAt), outcome: e.outcome })));

export function totalsOf(entries: Entry[]): Totals {
  const n = (...outcomes: Outcome[]) => entries.filter((e) => outcomes.includes(e.outcome)).length;
  const present = entries.filter((e) => isPresent(e.outcome)).length;
  return {
    expected: entries.length,
    present,
    onTime: n("on_time"),
    late: n("late"),
    absent: n("absent", "excused"),
    excused: n("excused"),
    waiting: n("waiting"),
    usherAssisted: entries.filter((e) => e.attendance?.method === "usher").length,
    percent: percent(present, entries.length),
  };
}
