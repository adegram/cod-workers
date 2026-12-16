import {
  otpRequestSchema,
  otpVerifySchema,
  parish,
  type SignUpInput,
  signUpSchema,
  signUpVerifySchema,
} from "@cod/core";
import { departments, users } from "@cod/db";
import { getConnInfo } from "@hono/node-server/conninfo";
import { eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import type { Deps } from "../context.ts";
import { AppError, violates } from "../errors.ts";
import { OTP_TTL_MINUTES } from "../otp.ts";
import { pickSite } from "../sites.ts";
import { validate } from "../validate.ts";

const badCode = () =>
  new AppError(400, "bad_code", "That code is wrong or has expired. Check it or ask for a new one");

/** Used only for loose limits, so a spoofed header gains little: phone and total limits still apply. */
function clientIp(c: Context): string | null {
  const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  try {
    return getConnInfo(c).remote.address ?? null;
  } catch {
    return null; // No socket, as in tests.
  }
}

export function authRoutes({ env, db, auth, portal, backoffice, otp, sendSms }: Deps) {
  const sendCode = (phone: string, code: string) => {
    const text = `${code} is your ${parish.name} Workers Portal code. It expires in ${OTP_TTL_MINUTES} minutes. Don't share it.`;
    // Not awaited: a slower reply would reveal which numbers are registered.
    sendSms(phone, text).catch((error) => console.error("SMS failed:", error));
  };

  /** Trades a valid code for a session cookie. */
  const startSession = async (c: Context, phone: string, code: string) => {
    const response = await pickSite(c, portal, backoffice).auth.api.verifyPhoneNumber({
      body: { phoneNumber: phone, code },
      headers: c.req.raw.headers,
      asResponse: true,
    });
    if (response.status === 403) {
      throw new AppError(
        403,
        "no_backoffice_access",
        "Only the head pastor and the admin can sign in here. Please use the Workers Portal",
      );
    }
    if (!response.ok) throw badCode();
    for (const cookie of response.headers.getSetCookie()) {
      c.header("set-cookie", cookie, { append: true });
    }
  };

  const checkDepartment = async (input: SignUpInput) => {
    if (input.departmentId === null) return;
    const found = await db.$count(departments, eq(departments.id, input.departmentId));
    if (!found) throw new AppError(400, "invalid_input", "Choose your department");
  };

  return (
    new Hono()
      // The reply is the same whether or not the number is registered.
      .post("/otp/request", validate("json", otpRequestSchema), async (c) => {
        const { phone } = c.req.valid("json");
        const code = await otp.request(phone, clientIp(c));
        const [user] = await db
          .select({ status: users.status })
          .from(users)
          .where(eq(users.phoneNumber, phone));
        if (user?.status === "active" || user?.status === "pending") sendCode(phone, code);
        return c.json({ ok: true });
      })

      .post("/otp/verify", validate("json", otpVerifySchema), async (c) => {
        const { phone, code } = c.req.valid("json");
        await startSession(c, phone, code);
        return c.json({ ok: true });
      })

      .post("/sign-up", validate("json", signUpSchema), async (c) => {
        const input = c.req.valid("json");
        await checkDepartment(input);
        sendCode(input.phone, await otp.request(input.phone, clientIp(c)));
        return c.json({ ok: true });
      })

      .post("/sign-up/verify", validate("json", signUpVerifySchema), async (c) => {
        const { code, ...input } = c.req.valid("json");
        await checkDepartment(input);

        const sessionCode = await db
          .transaction(async (tx) => {
            if (!(await otp.verify(tx, input.phone, code))) return null;
            // If this throws, the code is put back, so they can fix the form and reuse it.
            await tx.insert(users).values({
              name: input.fullName,
              phoneNumber: input.phone,
              phoneNumberVerified: true,
              whatsapp: input.whatsapp,
              email: input.email,
              departmentId: input.departmentId,
              otherDepartment: input.departmentId === null ? input.otherDepartment : null,
              position: input.position,
              consentedAt: new Date(),
            });
            return otp.issue(tx, input.phone, null);
          })
          .catch((error) => {
            const constraint = violates(error, "unique");
            if (constraint === null) throw error;
            throw constraint.includes("email")
              ? new AppError(409, "email_taken", "Another worker already uses that email address")
              : new AppError(409, "phone_taken", "You already have an account. Please sign in");
          });
        if (!sessionCode) throw badCode();

        await startSession(c, input.phone, sessionCode);
        return c.json({ ok: true }, 201);
      })

      .post("/google", async (c) => {
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
          throw new AppError(404, "google_off", "Google sign-in isn't set up yet");
        }
        const site = pickSite(c, portal, backoffice);
        const response = await site.auth.api.signInSocial({
          body: {
            provider: "google",
            callbackURL: `${site.url}/`,
            errorCallbackURL: `${site.url}/sign-in`,
            disableRedirect: true,
          },
          headers: c.req.raw.headers,
          asResponse: true,
        });
        for (const cookie of response.headers.getSetCookie()) {
          c.header("set-cookie", cookie, { append: true });
        }
        const { url } = (await response.json()) as { url: string };
        return c.json({ url });
      })
      .get("/callback/google", async (c) => {
        const site = pickSite(c, portal, backoffice);
        const response = await site.auth.handler(c.req.raw);
        return response.status === 403
          ? c.redirect(`${site.url}/sign-in?error=no_backoffice_access`)
          : response;
      })

      .post("/sign-out", async (c) => {
        const response = await auth.api.signOut({ headers: c.req.raw.headers, asResponse: true });
        for (const cookie of response.headers.getSetCookie()) {
          c.header("set-cookie", cookie, { append: true });
        }
        return c.json({ ok: true });
      })
  );
}
