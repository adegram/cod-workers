import {
  attendanceStatus,
  type CheckInResult,
  minutesLate,
  type Service,
  servicePhase,
  type SignedIn,
} from "@cod/core";
import { attendance, type Db, departments, services, users } from "@cod/db";
import { and, eq } from "drizzle-orm";
import { AppError, notFound } from "./errors.ts";
import { loadRoster, sundaysOf } from "./roster.ts";

type ServiceRow = typeof services.$inferSelect;
type AttendanceRow = typeof attendance.$inferSelect;

export const toService = (row: ServiceRow, now: Date): Service => ({
  id: row.id,
  name: row.name,
  opensAt: row.opensAt.toISOString(),
  startsAt: row.startsAt.toISOString(),
  lateAfter: row.lateAfter.toISOString(),
  closesAt: row.closesAt.toISOString(),
  phase: servicePhase(row, now),
});

export const signedIn = (row: AttendanceRow, service: ServiceRow): SignedIn => ({
  checkedInAt: row.checkedInAt.toISOString(),
  status: row.status,
  minutesLate: row.status === "late" ? minutesLate(row.checkedInAt, service.lateAfter) : null,
});

export async function findOpenService(db: Db, id: string, now: Date): Promise<ServiceRow> {
  const [service] = await db.select().from(services).where(eq(services.id, id));
  if (!service) throw notFound("Service");
  if (servicePhase(service, now) !== "open") {
    throw new AppError(409, "service_not_open", `Sign-in isn't open for ${service.name}`);
  }
  return service;
}

export async function findAttendance(db: Db, serviceId: string, userId: string) {
  const [row] = await db
    .select()
    .from(attendance)
    .where(and(eq(attendance.serviceId, serviceId), eq(attendance.userId, userId)));
  return row;
}

/** Records an active worker once. Signing in again returns the first record unchanged. */
export async function recordAttendance(
  db: Db,
  service: ServiceRow,
  userId: string,
  now: Date,
  how: { method: "qr" } | { method: "usher"; recordedBy: string },
): Promise<CheckInResult> {
  const [worker] = await db
    .select({ user: users, department: departments.name })
    .from(users)
    .leftJoin(departments, eq(departments.id, users.departmentId))
    .where(and(eq(users.id, userId), eq(users.status, "active")));
  if (!worker) throw notFound("Worker");

  const [inserted] = await db
    .insert(attendance)
    .values({
      serviceId: service.id,
      userId,
      departmentId: worker.user.departmentId,
      checkedInAt: now,
      status: attendanceStatus(now, service.lateAfter),
      ...how,
    })
    .onConflictDoNothing({ target: [attendance.serviceId, attendance.userId] })
    .returning();
  const row = inserted ?? (await findAttendance(db, service.id, userId))!;

  return {
    already: !inserted,
    ...signedIn(row, service),
    service: toService(service, now),
    worker: {
      fullName: worker.user.name,
      workerCode: worker.user.workerCode!,
      department: worker.department,
      position: worker.user.position,
    },
    lastSundays: await lastSundays(db, worker.user.id, now),
  };
}

/** The last 8 Sundays that count for this person, oldest first. True means they attended. */
async function lastSundays(db: Db, userId: string, now: Date) {
  const entries = await loadRoster(db, now, {
    from: new Date(now.getTime() - 120 * 24 * 60 * 60 * 1000),
    to: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    userId,
    scope: "all",
  });
  return sundaysOf(entries)
    .slice(-8)
    .map((s) => s.result === "attended");
}
