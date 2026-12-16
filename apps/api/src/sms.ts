import type { Env } from "./env.ts";

export type SendSms = (phone: string, message: string) => Promise<void>;

export function createSms(env: Env): SendSms {
  if (env.SMS_PROVIDER === "console") {
    return async (phone, message) => console.log(`[sms to ${phone}] ${message}`);
  }
  return async (phone, message) => {
    const response = await fetch(new URL("/api/sms/send", env.TERMII_BASE_URL), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: env.TERMII_API_KEY,
        from: env.TERMII_SENDER_ID,
        to: phone.replace("+", ""),
        sms: message,
        type: "plain",
        channel: "dnd",
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Termii replied ${response.status}`);
  };
}
