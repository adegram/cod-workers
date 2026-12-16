/** Entrance QR codes. Server only: import from "@cod/core/qr", never from a web app. */
import { createHmac, timingSafeEqual } from "node:crypto";

export const QR_WINDOW_MS = 10_000;
/** How long the previous code still works after the screen has moved on. */
export const QR_GRACE_MS = 5_000;

const sign = (secret: string, serviceId: string, window: number) =>
  createHmac("sha256", secret).update(`qr:${serviceId}.${window}`).digest("base64url");

export function createQrToken(secret: string, serviceId: string, now: Date) {
  const window = Math.floor(now.getTime() / QR_WINDOW_MS);
  return {
    token: `${serviceId}.${window}.${sign(secret, serviceId, window)}`,
    refreshInMs: (window + 1) * QR_WINDOW_MS - now.getTime(),
  };
}

export type QrCheck =
  | { ok: true; serviceId: string }
  /** "expired" is a real code that is too old; "invalid" was never ours. */
  | { ok: false; reason: "expired" | "invalid" };

export function verifyQrToken(secret: string, token: string, now: Date): QrCheck {
  const match = /^([0-9a-f-]{36})\.(\d{1,12})\.([\w-]{43})$/.exec(token);
  if (!match) return { ok: false, reason: "invalid" };
  const [, serviceId, windowText, signature] = match as unknown as [string, string, string, string];
  const window = Number(windowText);
  const expected = Buffer.from(sign(secret, serviceId, window));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return { ok: false, reason: "invalid" };
  }
  const age = now.getTime() - window * QR_WINDOW_MS;
  return age >= 0 && age < QR_WINDOW_MS + QR_GRACE_MS
    ? { ok: true, serviceId }
    : { ok: false, reason: "expired" };
}
