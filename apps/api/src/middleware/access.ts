import { isAdmin, type Role } from "@cod/core";
import { departments, users } from "@cod/db";
import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import type { AppContext, CurrentUser, Deps } from "../context.ts";
import { AppError, forbidden } from "../errors.ts";

/** Signed in, whatever their status. Use only where pending people are allowed. */
export const requireSession = ({ auth, db }: Deps) =>
  createMiddleware<AppContext>(async (c, next) => {
    const { response: session, headers } = await auth.api.getSession({
      headers: c.req.raw.headers,
      returnHeaders: true,
    });
    if (!session) throw new AppError(401, "signed_out", "Please sign in");

    const [user] = await db
      .select({ id: users.id, role: users.role, status: users.status })
      .from(users)
      .where(eq(users.id, session.user.id));
    if (!user) throw new AppError(401, "signed_out", "Please sign in");
    const hodOf = await db
      .select({ id: departments.id, name: departments.name })
      .from(departments)
      .where(eq(departments.hodUserId, user.id))
      .orderBy(departments.name);

    c.set("user", { ...user, hodOf });
    await next();
    // Passes on the refreshed cookie that keeps the 90 days rolling.
    for (const cookie of headers.getSetCookie()) c.header("set-cookie", cookie, { append: true });
  });

/** Approved workers only. Goes after requireSession. */
export const requireActive = createMiddleware<AppContext>(async (c, next) => {
  if (c.get("user").status !== "active") {
    throw new AppError(403, "not_active", "Your account isn't active");
  }
  await next();
});

export const requireRole = (...allowed: Role[]) =>
  createMiddleware<AppContext>(async (c, next) => {
    if (!allowed.includes(c.get("user").role)) throw forbidden();
    await next();
  });

/** HODs and admins. Routes must still scope their query with departmentScope. */
export const requireLeader = createMiddleware<AppContext>(async (c, next) => {
  const user = c.get("user");
  if (!isAdmin(user.role) && user.hodOf.length === 0) throw forbidden();
  await next();
});

/** "all" for admins; otherwise only the departments this person heads. */
export const departmentScope = (user: CurrentUser): "all" | string[] =>
  isAdmin(user.role) ? "all" : user.hodOf.map((d) => d.id);
