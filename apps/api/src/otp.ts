import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { type Db, type DbOrTx, otpCodes } from "@cod/db";
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { AppError } from "./errors.ts";

export const OTP_TTL_MINUTES = 5;
export const OTP_MAX_ATTEMPTS = 3;
export const OTP_COOLDOWN_SECONDS = 60;
const HOUR = 60 * 60 * 1000;
/** Per IP is loose on purpose: everyone on church Wi-Fi can share one address. */
export const OTP_HOURLY_LIMITS = { phone: 5, ip: 300, total: 1000 };

export function createOtp(db: Db, secret: string) {
  const hash = (phone: string, code: string) =>
    createHmac("sha256", secret).update(`otp:${phone}:${code}`).digest("hex");

  async function issue(tx: DbOrTx, phone: string, ip: string | null) {
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    await tx.insert(otpCodes).values({
      phone,
      ip,
      codeHash: hash(phone, code),
      expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60_000),
    });
    return code;
  }

  return {
    /** Creates a code without rate limits, for use inside the server only. */
    issue,

    /** Creates a code for someone who asked for one, within the limits. */
    async request(phone: string, ip: string | null): Promise<string> {
      return db.transaction(async (tx) => {
        // One at a time, so parallel requests can't slip past the limits.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('otp_request'))`);
        const since = gt(otpCodes.createdAt, new Date(Date.now() - HOUR));
        const [latest] = await tx
          .select({ createdAt: otpCodes.createdAt })
          .from(otpCodes)
          .where(eq(otpCodes.phone, phone))
          .orderBy(desc(otpCodes.createdAt))
          .limit(1);
        if (latest && Date.now() - latest.createdAt.getTime() < OTP_COOLDOWN_SECONDS * 1000) {
          throw new AppError(
            429,
            "otp_cooldown",
            "Please wait a minute before asking for another code",
          );
        }
        const tooMany =
          (await tx.$count(otpCodes, and(eq(otpCodes.phone, phone), since))) >=
            OTP_HOURLY_LIMITS.phone ||
          (ip !== null &&
            (await tx.$count(otpCodes, and(eq(otpCodes.ip, ip), since))) >= OTP_HOURLY_LIMITS.ip) ||
          (await tx.$count(otpCodes, since)) >= OTP_HOURLY_LIMITS.total;
        if (tooMany) {
          throw new AppError(429, "otp_limit", "Too many codes requested. Try again in an hour");
        }
        return issue(tx, phone, ip);
      });
    },

    /**
     * Checks a code against the newest one for that phone and uses it up if it matches.
     * Counting the attempt first means parallel guesses can't exceed the limit.
     */
    async verify(tx: DbOrTx, phone: string, code: string): Promise<boolean> {
      const newest = tx
        .select({ id: otpCodes.id })
        .from(otpCodes)
        .where(eq(otpCodes.phone, phone))
        .orderBy(desc(otpCodes.createdAt))
        .limit(1);
      const [row] = await tx
        .update(otpCodes)
        .set({ attempts: sql`${otpCodes.attempts} + 1` })
        .where(
          and(
            eq(otpCodes.id, sql`(${newest})`),
            isNull(otpCodes.consumedAt),
            gt(otpCodes.expiresAt, new Date()),
            lt(otpCodes.attempts, OTP_MAX_ATTEMPTS),
          ),
        )
        .returning();
      if (!row) return false;
      if (!timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(hash(phone, code)))) return false;
      const used = await tx
        .update(otpCodes)
        .set({ consumedAt: new Date() })
        .where(and(eq(otpCodes.id, row.id), isNull(otpCodes.consumedAt)))
        .returning({ id: otpCodes.id });
      return used.length === 1;
    },
  };
}

export type Otp = ReturnType<typeof createOtp>;
