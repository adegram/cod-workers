import type { ApiError, SiteConfig } from "@cod/core";
import type { Db } from "@cod/db";
import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { createAuth } from "./auth.ts";
import type { Env } from "./env.ts";
import { AppError } from "./errors.ts";
import { mayUseBackoffice } from "./middleware/access.ts";
import { createOtp } from "./otp.ts";
import { authRoutes } from "./routes/auth.ts";
import { checkInRoutes } from "./routes/checkins.ts";
import { leaderRoutes } from "./routes/leaders.ts";
import { manageRoutes } from "./routes/manage.ts";
import { myRoutes } from "./routes/me.ts";
import { peopleRoutes } from "./routes/people.ts";
import { serviceRoutes } from "./routes/services.ts";
import type { SendSms } from "./sms.ts";

export function createApp(env: Env, db: Db, sendSms: SendSms, now = () => new Date()) {
  const otp = createOtp(db, env.BETTER_AUTH_SECRET);
  const portal = { url: env.PORTAL_URL, auth: createAuth(env, db, otp, env.PORTAL_URL) };
  const backoffice = {
    url: env.BACKOFFICE_URL,
    auth: createAuth(env, db, otp, env.BACKOFFICE_URL, (id) => mayUseBackoffice(env, db, id)),
  };
  const deps = {
    env,
    db,
    otp,
    sendSms,
    now,
    portal,
    backoffice,
    auth: portal.auth,
  };
  const fail = (code: string, message: string): ApiError => ({ error: { code, message } });

  return new Hono()
    .basePath("/api")
    .use(csrf({ origin: [env.PORTAL_URL, env.BACKOFFICE_URL] }))
    .get("/health", (c) => c.json({ ok: true }))
    .get("/config", (c) =>
      c.json({
        google: !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET,
        geofence: env.church !== null,
        leaderRoles: env.LEADER_ROLES_ENABLED,
        portalUrl: env.PORTAL_URL,
        backofficeUrl: env.BACKOFFICE_URL,
      } satisfies SiteConfig),
    )
    .route("/auth", authRoutes(deps))
    .route("/", peopleRoutes(deps))
    .route("/services", serviceRoutes(deps))
    .route("/", checkInRoutes(deps))
    .route("/", myRoutes(deps))
    .route("/", leaderRoutes(deps))
    .route("/", manageRoutes(deps))
    .notFound((c) => c.json(fail("not_found", "Not found"), 404))
    .onError((error, c) => {
      if (error instanceof AppError) return c.json(fail(error.code, error.message), error.status);
      if (error instanceof HTTPException) {
        return c.json(fail("bad_request", error.message || "Bad request"), error.status);
      }
      console.error(error);
      return c.json(fail("server_error", "Something went wrong. Please try again"), 500);
    });
}
