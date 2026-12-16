import { z } from "zod";

const optional = z.preprocess((v) => (v === "" ? undefined : v), z.string().optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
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
  })
  .refine((e) => new URL(e.PORTAL_URL).protocol === new URL(e.BACKOFFICE_URL).protocol, {
    message: "PORTAL_URL and BACKOFFICE_URL must both use https (or both http, in development)",
  })
  .refine((e) => e.SMS_PROVIDER !== "termii" || (e.TERMII_API_KEY && e.TERMII_SENDER_ID), {
    message: "TERMII_API_KEY and TERMII_SENDER_ID are required when SMS_PROVIDER=termii",
  })
  .refine((e) => e.NODE_ENV !== "production" || e.SMS_PROVIDER === "termii", {
    message: "SMS_PROVIDER=console prints sign-in codes to the log, so it can't run in production",
  });

export type Env = z.output<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) throw new Error(`Bad environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}
