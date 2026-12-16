import { accounts, type Db, sessions, users, verifications } from "@cod/db";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { phoneNumber } from "better-auth/plugins";
import type { Env } from "./env.ts";
import type { Otp } from "./otp.ts";

const DAY = 60 * 60 * 24;

/**
 * Better Auth owns sessions, cookies and the Google exchange. Its own routes are not
 * exposed, apart from the Google callback: our routes in routes/auth.ts call it.
 *
 * Each web app gets its own instance because Google must return people to the app they
 * came from. Accounts and sessions are shared, so either instance can read any session.
 */
export function createAuth(
  env: Env,
  db: Db,
  otp: Otp,
  siteUrl: string,
  /** Decides who may sign in to this app at all. Everyone, if left out. */
  maySignIn?: (userId: string) => Promise<boolean>,
) {
  const google =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          // Google only signs in workers whose record already has this email.
          disableSignUp: true,
        }
      : undefined;

  return betterAuth({
    appName: "Workers Portal",
    baseURL: siteUrl,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [siteUrl],
    telemetry: { enabled: false },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    advanced: { database: { generateId: "uuid" } },
    session: { expiresIn: 90 * DAY, updateAge: DAY },
    socialProviders: google ? { google } : {},
    account: {
      updateAccountOnSignIn: false,
      // Google has verified the address; ours was typed at sign-up and checked on approval.
      accountLinking: { enabled: true, requireLocalEmailVerified: false },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            if (maySignIn && !(await maySignIn(session.userId))) {
              throw new APIError("FORBIDDEN", { message: "Not allowed to sign in here" });
            }
          },
        },
      },
      account: {
        create: {
          // We only need to know who they are, so Google's tokens are never stored.
          before: async (account) => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null },
          }),
        },
      },
    },
    plugins: [
      phoneNumber({
        // Codes are created, hashed, limited and sent by otp.ts.
        sendOTP: () => {
          throw new Error("Codes are sent by routes/auth.ts");
        },
        verifyOTP: ({ phoneNumber: phone, code }) => otp.verify(db, phone, code),
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
