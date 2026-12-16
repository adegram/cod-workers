import {
  checkInSchema,
  isAtChurch,
  manualCheckInSchema,
  type WorkerMatch,
  workerSearchSchema,
} from "@cod/core";
import { createQrToken, verifyQrToken } from "@cod/core/qr";
import { attendance, departments, services, users } from "@cod/db";
import { and, asc, eq, gt, ilike, lte, or } from "drizzle-orm";
import { Hono } from "hono";
import { findAttendance, findOpenService, recordAttendance } from "../attendance.ts";
import type { AppContext, Deps } from "../context.ts";
import { AppError } from "../errors.ts";
import { requireActive, requireRole, requireSession } from "../middleware/access.ts";
import { validate } from "../validate.ts";

export function checkInRoutes(deps: Deps) {
  const { db, env, now } = deps;
  const active = [requireSession(deps), requireActive] as const;
  const door = requireRole("usher", "admin", "head_pastor");

  const routes = new Hono<AppContext>()
    .post("/checkins", ...active, validate("json", checkInSchema), async (c) => {
      const at = now();
      const { token, location } = c.req.valid("json");
      const userId = c.get("user").id;

      const qr = verifyQrToken(env.BETTER_AUTH_SECRET, token, at);
      if (!qr.ok) {
        throw qr.reason === "expired"
          ? new AppError(400, "qr_expired", "This code has expired, scan the screen again")
          : new AppError(400, "qr_invalid", "That isn't a sign-in code. Scan the entrance screen");
      }
      const service = await findOpenService(db, qr.serviceId, at);

      // Someone already signed in just sees their record, wherever they are.
      if (env.church && !(await findAttendance(db, service.id, userId))) {
        if (!location) {
          throw new AppError(
            400,
            "location_needed",
            "Allow location so we can see you're at church, or ask an usher to sign you in",
          );
        }
        // The location is used for this check only. Don't store or log it.
        if (!isAtChurch(location, env.church)) {
          throw new AppError(
            403,
            "not_at_church",
            "Your phone doesn't seem to be at the church. Ask an usher to sign you in",
          );
        }
      }
      return c.json(await recordAttendance(db, service, userId, at, { method: "qr" }));
    })

    .post("/checkins/manual", ...active, door, validate("json", manualCheckInSchema), async (c) => {
      const at = now();
      const { userId, serviceId } = c.req.valid("json");
      const service = await findOpenService(db, serviceId, at);
      return c.json(
        await recordAttendance(db, service, userId, at, {
          method: "usher",
          recordedBy: c.get("user").id,
        }),
      );
    })

    .get("/workers/search", ...active, door, validate("query", workerSearchSchema), async (c) => {
      const { q, serviceId } = c.req.valid("query");
      const contains = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
      const rows = await db
        .select({
          id: users.id,
          fullName: users.name,
          workerCode: users.workerCode,
          department: departments.name,
          signedInAt: attendance.checkedInAt,
        })
        .from(users)
        .leftJoin(departments, eq(departments.id, users.departmentId))
        .leftJoin(
          attendance,
          and(eq(attendance.userId, users.id), eq(attendance.serviceId, serviceId)),
        )
        .where(
          and(
            eq(users.status, "active"),
            or(ilike(users.name, contains), ilike(users.workerCode, contains)),
          ),
        )
        .orderBy(asc(users.name))
        .limit(20);
      return c.json(
        rows.map((r) => ({
          ...r,
          workerCode: r.workerCode!,
          signedInAt: r.signedInAt?.toISOString() ?? null,
        })) satisfies WorkerMatch[],
      );
    });

  if (env.NODE_ENV === "development") {
    // Behind the portal's "Simulate a scan" button. Doesn't exist outside development.
    routes.get("/dev/qr", ...active, async (c) => {
      const at = now();
      const [open] = await db
        .select({ id: services.id })
        .from(services)
        .where(and(lte(services.opensAt, at), gt(services.closesAt, at)))
        .limit(1);
      if (!open) throw new AppError(404, "not_found", "No service is open right now");
      return c.json(createQrToken(env.BETTER_AUTH_SECRET, open.id, at));
    });
  }
  return routes;
}
