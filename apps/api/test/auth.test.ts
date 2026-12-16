import { accounts, departments, otpCodes, sessions, users } from "@cod/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOtp, OTP_HOURLY_LIMITS } from "../src/otp.ts";
import {
  addDepartment,
  addUser,
  api,
  app,
  cookiesOf,
  db,
  env,
  newPhone,
  reset,
  sent,
  signIn,
  skipCooldown,
} from "./helpers.ts";

beforeEach(reset);
afterEach(() => vi.unstubAllGlobals());
afterAll(() => db.close());

const request = (phone: string) => api("POST", "/auth/otp/request", { body: { phone } });
const verify = (phone: string, code: string) =>
  api("POST", "/auth/otp/verify", { body: { phone, code } });
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

describe("phone sign-in", () => {
  it("signs in with the code and returns /me", async () => {
    const choir = await addDepartment("Choir");
    const user = await addUser({ departmentId: choir.id });
    const cookie = await signIn(user.phoneNumber);
    const me = await api("GET", "/me", { cookie });
    expect(me.status).toBe(200);
    expect(me.json).toMatchObject({
      id: user.id,
      role: "worker",
      status: "active",
      department: { name: "Choir" },
      hodOf: [],
    });
  });

  it("uses an HttpOnly cookie", async () => {
    const user = await addUser();
    await request(user.phoneNumber);
    const result = await verify(user.phoneNumber, sent[0]!.code);
    expect(result.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(result.headers.get("set-cookie")).toMatch(/SameSite=Lax/i);
  });

  it("never stores the code itself", async () => {
    const user = await addUser();
    await request(user.phoneNumber);
    const [row] = await db.select().from(otpCodes);
    expect(JSON.stringify(row)).not.toContain(sent[0]!.code);
  });

  it("gives unknown and inactive numbers the same reply but no SMS", async () => {
    const active = await addUser();
    const inactive = await addUser({ status: "inactive" });
    const replies = [];
    for (const phone of [active.phoneNumber, inactive.phoneNumber, newPhone()]) {
      const { status, json } = await request(phone);
      replies.push({ status, json });
    }
    expect(new Set(replies.map((r) => JSON.stringify(r))).size).toBe(1);
    expect(sent.map((s) => s.phone)).toEqual([active.phoneNumber]);
  });

  it("rejects a used code", async () => {
    const user = await addUser();
    await request(user.phoneNumber);
    const { code } = sent[0]!;
    expect((await verify(user.phoneNumber, code)).status).toBe(200);
    expect((await verify(user.phoneNumber, code)).status).toBe(400);
  });

  it("rejects an expired code", async () => {
    const user = await addUser();
    await request(user.phoneNumber);
    await db.update(otpCodes).set({ expiresAt: new Date(Date.now() - 1) });
    expect((await verify(user.phoneNumber, sent[0]!.code)).status).toBe(400);
  });

  it("locks a code after 3 wrong tries", async () => {
    const user = await addUser();
    await request(user.phoneNumber);
    const { code } = sent[0]!;
    for (let i = 0; i < 3; i++) {
      expect((await verify(user.phoneNumber, wrong(code))).status).toBe(400);
    }
    expect((await verify(user.phoneNumber, code)).status).toBe(400);
  });

  it("replaces the old code when a new one is sent", async () => {
    const user = await addUser();
    await request(user.phoneNumber);
    await skipCooldown();
    await request(user.phoneNumber);
    if (sent[0]!.code !== sent[1]!.code) {
      expect((await verify(user.phoneNumber, sent[0]!.code)).status).toBe(400);
    }
    expect((await verify(user.phoneNumber, sent[1]!.code)).status).toBe(200);
  });

  it("allows one code a minute, even in parallel", async () => {
    const user = await addUser();
    const results = await Promise.all([1, 2, 3].map(() => request(user.phoneNumber)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 429, 429]);
    expect(sent).toHaveLength(1);
  });

  it("allows 5 codes an hour per phone", async () => {
    const user = await addUser();
    for (let i = 0; i < OTP_HOURLY_LIMITS.phone; i++) {
      expect((await request(user.phoneNumber)).status).toBe(200);
      await skipCooldown();
    }
    expect((await request(user.phoneNumber)).json.error.code).toBe("otp_limit");
  });

  it("caps codes per IP address", async () => {
    const otp = createOtp(db, env.BETTER_AUTH_SECRET);
    await db.execute(sql`
      insert into otp_codes (phone, code_hash, ip, expires_at)
      select 'x' || g, 'x', '1.2.3.4', now() from generate_series(1, ${OTP_HOURLY_LIMITS.ip}) g`);
    await expect(otp.request(newPhone(), "1.2.3.4")).rejects.toMatchObject({ code: "otp_limit" });
    await expect(otp.request(newPhone(), "5.6.7.8")).resolves.toMatch(/^\d{6}$/);
  });

  it("rejects bad phone numbers", async () => {
    expect((await request("12345")).status).toBe(400);
  });

  it("signs out", async () => {
    const cookie = await signIn((await addUser()).phoneNumber);
    expect((await api("POST", "/auth/sign-out", { cookie })).status).toBe(200);
    expect((await api("GET", "/me", { cookie })).status).toBe(401);
    expect(await db.$count(sessions)).toBe(0);
  });

  it("needs a session for /me", async () => {
    expect((await api("GET", "/me")).status).toBe(401);
  });

  it("doesn't expose Better Auth's own routes", async () => {
    for (const path of ["/auth/sign-up/email", "/auth/update-user", "/auth/phone-number/verify"]) {
      expect((await api("POST", path, { body: {} })).status).toBe(404);
    }
  });
});

describe("worker sign-up", () => {
  const form = (departmentId: string | null, extra = {}) => ({
    fullName: "Ada Obi",
    phone: newPhone(),
    email: "ada@example.com",
    departmentId,
    consent: true,
    ...extra,
  });
  const signUp = async (body: ReturnType<typeof form>) => {
    await api("POST", "/auth/sign-up", { body });
    const code = sent.findLast((s) => s.phone === body.phone)!.code;
    return api("POST", "/auth/sign-up/verify", { body: { ...body, code } });
  };

  it("creates a pending worker who can see only /me", async () => {
    const choir = await addDepartment("Choir");
    const result = await signUp(form(choir.id, { position: "Alto" }));
    expect(result.status).toBe(201);
    const { cookie } = result;
    const me = await api("GET", "/me", { cookie });
    expect(me.json).toMatchObject({
      status: "pending",
      role: "worker",
      workerCode: null,
      position: "Alto",
    });
    expect((await api("GET", "/sign-ups", { cookie })).json.error.code).toBe("not_active");
    const [row] = await db.select().from(users);
    expect(row).toMatchObject({ phoneNumberVerified: true, consentedAt: expect.any(Date) });
  });

  it("creates nothing until the phone is confirmed", async () => {
    const choir = await addDepartment("Choir");
    const body = form(choir.id);
    await api("POST", "/auth/sign-up", { body });
    const result = await api("POST", "/auth/sign-up/verify", {
      body: { ...body, code: wrong(sent[0]!.code) },
    });
    expect(result.status).toBe(400);
    expect(await db.$count(users)).toBe(0);
    expect((await db.select().from(otpCodes))[0]!.attempts).toBe(1);
  });

  it("ignores attempts to pick a role or status", async () => {
    const choir = await addDepartment("Choir");
    await signUp(form(choir.id, { role: "admin", status: "active" }));
    expect((await db.select().from(users))[0]).toMatchObject({ role: "worker", status: "pending" });
  });

  it("keeps the typed department for Others", async () => {
    await signUp(form(null, { otherDepartment: "Car park" }));
    expect((await db.select().from(users))[0]).toMatchObject({
      departmentId: null,
      otherDepartment: "Car park",
    });
  });

  it("refuses an unknown department", async () => {
    const result = await api("POST", "/auth/sign-up", { body: form(crypto.randomUUID()) });
    expect(result.status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it("refuses a phone that already has an account", async () => {
    const choir = await addDepartment("Choir");
    const user = await addUser();
    const result = await signUp(form(choir.id, { phone: user.phoneNumber }));
    expect(result.json.error.code).toBe("phone_taken");
  });

  it("refuses a taken email but lets them fix it with the same code", async () => {
    const choir = await addDepartment("Choir");
    await addUser({ email: "ada@example.com" });
    const body = form(choir.id);
    expect((await signUp(body)).json.error.code).toBe("email_taken");
    const retry = await api("POST", "/auth/sign-up/verify", {
      body: { ...body, email: "ada2@example.com", code: sent[0]!.code },
    });
    expect(retry.status).toBe(201);
  });
});

describe("Google sign-in", () => {
  /** Walks the real redirect flow with Google's token endpoint faked. */
  async function google(
    profile: { email: string; email_verified: boolean },
    site = "http://localhost:3000",
  ) {
    const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
    const idToken = `${part({ alg: "none" })}.${part({
      sub: `google-${profile.email}`,
      name: "Google Name",
      picture: "https://example.com/photo.png",
      ...profile,
    })}.x`;
    vi.stubGlobal("fetch", async () =>
      Response.json({ access_token: "secret-token", id_token: idToken, token_type: "Bearer" }),
    );
    // As the web apps' proxy sends it: the API's own address plus the original host.
    const proxied = (path: string, init: RequestInit = {}) =>
      app.request(`http://localhost:4000/api${path}`, {
        ...init,
        headers: { origin: site, "x-forwarded-host": new URL(site).host, ...init.headers },
      });
    const start = await proxied("/auth/google", { method: "POST" });
    const url = new URL(((await start.json()) as { url: string }).url);
    expect(url.hostname).toBe("accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toBe(`${site}/api/auth/callback/google`);
    const response = await proxied(
      `/auth/callback/google?code=x&state=${url.searchParams.get("state")}`,
      { headers: { cookie: cookiesOf(start) } },
    );
    return { location: response.headers.get("location")!, cookie: cookiesOf(response) };
  }

  it("signs in the worker whose record has that email, storing no tokens or name", async () => {
    const user = await addUser({ email: "ada@example.com" });
    const { location, cookie } = await google({ email: "Ada@Example.com", email_verified: true });
    expect(location).toBe("http://localhost:3000/");
    expect((await api("GET", "/me", { cookie })).json).toMatchObject({
      id: user.id,
      fullName: "Test Person",
    });
    const [account] = await db.select().from(accounts);
    expect(account).toMatchObject({ accessToken: null, refreshToken: null, idToken: null });
  });

  it("keeps ordinary workers out of the backoffice", async () => {
    await addUser({ email: "ada@example.com" });
    const { location, cookie } = await google(
      { email: "ada@example.com", email_verified: true },
      "http://localhost:3001",
    );
    expect(location).toBe("http://localhost:3001/sign-in?error=no_backoffice_access");
    expect((await api("GET", "/me", { cookie })).status).toBe(401);
  });

  it("returns an admin to the backoffice when they started there", async () => {
    const user = await addUser({ email: "ada@example.com", role: "admin" });
    const { location, cookie } = await google(
      { email: "ada@example.com", email_verified: true },
      "http://localhost:3001",
    );
    expect(location).toBe("http://localhost:3001/");
    expect((await api("GET", "/me", { cookie })).json.id).toBe(user.id);
  });

  it("never creates an account", async () => {
    const { location } = await google({ email: "stranger@example.com", email_verified: true });
    expect(location).toMatch(/\/sign-in\?error=/);
    expect(await db.$count(users)).toBe(0);
  });

  it("refuses an email Google hasn't verified", async () => {
    await addUser({ email: "ada@example.com" });
    const { location } = await google({ email: "ada@example.com", email_verified: false });
    expect(location).toMatch(/\/sign-in\?error=/);
    expect(await db.$count(sessions)).toBe(0);
  });
});

it("tells the web apps where each other lives, and no secrets", async () => {
  expect((await api("GET", "/config")).json).toEqual({
    google: true,
    geofence: true,
    leaderRoles: true,
    portalUrl: "http://localhost:3000",
    backofficeUrl: "http://localhost:3001",
  });
});

it("lists departments publicly, without HODs", async () => {
  const user = await addUser();
  const choir = await addDepartment("Choir");
  await db.update(departments).set({ hodUserId: user.id }).where(eq(departments.id, choir.id));
  expect((await api("GET", "/departments")).json).toEqual([{ id: choir.id, name: "Choir" }]);
});
