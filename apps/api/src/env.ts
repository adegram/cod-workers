import { z } from "zod";

const blankToUndefined = (v: unknown) => (v === "" ? undefined : v);
const optional = z.preprocess(blankToUndefined, z.string().optional());
const optionalNumber = (min: number, max: number) =>
  z.preprocess(blankToUndefined, z.coerce.number().min(min).max(max).optional());

const envSchema = z
  .object({
    /** Production unless told otherwise, so development features can't leak out. */
    NODE_ENV: z.enum(["development", "test", "production"]).default("production"),
    DATABASE_URL: z.string().min(1),
    /** Where people open each app in the browser. */
    PORTAL_URL: z.url().transform((url) => new URL(url).origin),
    BACKOFFICE_URL: z.url().transform((url) => new URL(url).origin),
    PORT: z.coerce.number().default(4000),
    BETTER_AUTH_SECRET: z.string().min(32),
    SMS_PROVIDER: z.enum(["console", "termii"]),
    TERMII_API_KEY: optional,
    TERMII_SENDER_ID: optional,
    TERMII_BASE_URL: z.url().default("https://api.ng.termii.com"),
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    /**
     * HODs, and the head pastor giving out admin access. Saved for a later update: until
     * then only the head pastor and the admin can use the backoffice.
     */
    LEADER_ROLES_ENABLED: z.preprocess(blankToUndefined, z.stringbool().default(false)),
    /** Where the geofence is centred. Off when unset: it's planned for a later update. */
    CHURCH_LATITUDE: optionalNumber(-90, 90),
    CHURCH_LONGITUDE: optionalNumber(-180, 180),
    CHURCH_RADIUS_M: z.coerce.number().min(20).max(2000).default(150),
  })
  .refine((e) => new URL(e.PORTAL_URL).protocol === new URL(e.BACKOFFICE_URL).protocol, {
    message: "PORTAL_URL and BACKOFFICE_URL must both use https (or both http, in development)",
  })
  .refine((e) => e.SMS_PROVIDER !== "termii" || (e.TERMII_API_KEY && e.TERMII_SENDER_ID), {
    message: "TERMII_API_KEY and TERMII_SENDER_ID are required when SMS_PROVIDER=termii",
  })
  .refine((e) => e.NODE_ENV !== "production" || e.SMS_PROVIDER === "termii", {
    message: "SMS_PROVIDER=console prints sign-in codes to the log, so it can't run in production",
  })
  .refine((e) => (e.CHURCH_LATITUDE === undefined) === (e.CHURCH_LONGITUDE === undefined), {
    message: "Set both CHURCH_LATITUDE and CHURCH_LONGITUDE, or neither",
  })
  .transform((e) => ({
    ...e,
    church:
      e.CHURCH_LATITUDE !== undefined && e.CHURCH_LONGITUDE !== undefined
        ? {
            latitude: e.CHURCH_LATITUDE,
            longitude: e.CHURCH_LONGITUDE,
            radius: e.CHURCH_RADIUS_M,
          }
        : null,
  }));

export type Env = z.output<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) throw new Error(`Bad environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}
