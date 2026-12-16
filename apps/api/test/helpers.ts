import type { Role, UserStatus } from "@cod/core";
import { createDb, departments, otpCodes, users } from "@cod/db";
import { nextWorkerCode } from "@cod/db/setup";
import { eq, sql } from "drizzle-orm";
import { createApp } from "../src/app.ts";
import { loadEnv } from "../src/env.ts";
import { testDatabaseUrl } from "./config.ts";

const source = {
  NODE_ENV: "test",
  DATABASE_URL: testDatabaseUrl,
  PORTAL_URL: "http://localhost:3000",
  BACKOFFICE_URL: "http://localhost:3001",
  BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
  SMS_PROVIDER: "console",
  GOOGLE_CLIENT_ID: "test-client",
  GOOGLE_CLIENT_SECRET: "test-client-secret",
  // Off in real use for now; on here so the saved features stay tested.
  LEADER_ROLES_ENABLED: "true",
  CHURCH_LATITUDE: "6.5",
  CHURCH_LONGITUDE: "3.4",
};
export const env = loadEnv(source);
export const db = createDb(testDatabaseUrl);
export const sent: { phone: string; code: string }[] = [];
/** Set to freeze the server's clock. */
export const clock: { now: Date | null } = { now: null };
export const app = createApp(
  env,
  db,
  async (phone, message) => {
    sent.push({ phone, code: message.slice(0, 6) });
  },
  () => clock.now ?? new Date(),
);

export async function reset() {
  sent.length = 0;
  clock.now = null;
  await db.execute(
    sql`truncate follow_ups, excuses, attendance, services, otp_codes, verifications, accounts, sessions, users, departments cascade`,
  );
}

export async function api(
  method: string,
  path: string,
  { body, cookie }: { body?: unknown; cookie?: string } = {},
) {
  const response = await app.request(`http://localhost:3000/api${path}`, {
    method,
    headers: {
      origin: env.PORTAL_URL,
      ...(body !== undefined && { "content-type": "application/json" }),
      ...(cookie && { cookie }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    headers: response.headers,
    cookie: cookiesOf(response),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    json: (await response.json().catch(() => null)) as any,
  };
}

export const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

let n = 0;
export const newPhone = () => `+234700${String(++n).padStart(7, "0")}`;

export async function addDepartment(name: string) {
  const [row] = await db.insert(departments).values({ name }).returning();
  return row!;
}

export async function addUser(
  values: { role?: Role; status?: UserStatus; departmentId?: string; email?: string } = {},
) {
  const status = values.status ?? "active";
  const [row] = await db
    .insert(users)
    .values({
      name: "Test Person",
      phoneNumber: newPhone(),
      ...values,
      status,
      workerCode: status === "pending" ? null : await nextWorkerCode(db),
    })
    .returning();
  return row!;
}

/** Lets the same phone ask for another code straight away. */
export const skipCooldown = () =>
  db.update(otpCodes).set({ createdAt: sql`${otpCodes.createdAt} - interval '61 seconds'` });

export async function signIn(phone: string): Promise<string> {
  await api("POST", "/auth/otp/request", { body: { phone } });
  const code = sent.findLast((s) => s.phone === phone)!.code;
  const result = await api("POST", "/auth/otp/verify", { body: { phone, code } });
  if (result.status !== 200) throw new Error(`Sign-in failed: ${JSON.stringify(result.json)}`);
  return result.cookie;
}

export const getUser = async (id: string) =>
  (await db.select().from(users).where(eq(users.id, id)))[0]!;
