import type { Context } from "hono";
import type { Auth } from "./auth.ts";

export type Site = { url: string; auth: Auth };

/**
 * Which web app a request came through. Both proxy /api here and pass their own host along.
 * This picks where Google sends people back to and whose sign-in rule applies. It never
 * decides what a signed-in person may do: every route checks their role.
 */
export function pickSite(c: Context, portal: Site, backoffice: Site): Site {
  const host = c.req.header("x-forwarded-host") ?? c.req.header("host");
  return host === new URL(backoffice.url).host ? backoffice : portal;
}
