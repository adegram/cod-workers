import { createQrToken } from "@cod/core/qr";
import { fromLocal } from "@cod/core";
import { attendance, services } from "@cod/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadEnv } from "../src/env.ts";
import { addDepartment, addUser, api, clock, db, env, reset, signIn } from "./helpers.ts";

beforeEach(reset);
afterAll(() => db.close());

const SUNDAY = "2026-12-20";
const at = (time: string, date = SUNDAY) => fromLocal(date, time);
const atChurch = { latitude: 6.5, longitude: 3.4, accuracy: 20 };
const atHome = { latitude: 6.6, longitude: 3.4, accuracy: 20 };

async function addService(
  date = SUNDAY,
  name = "First Service",
  opens = "05:00",
  closes = "12:00",
) {
  const [row] = await db
    .insert(services)
    .values({
      name,
      opensAt: at(opens, date),
      startsAt: at("08:00", date),
      lateAfter: at("07:30", date),
      closesAt: at(closes, date),
    })
    .returning();
  return row!;
}

/** Scans the code the entrance screen shows at `codeAt`, with the server's clock at `time`. */
function scan(
  cookie: string,
  serviceId: string,
  time: Date,
  options: { codeAt?: Date; location?: object | null } = {},
) {
  clock.now = time;
  const { token } = createQrToken(env.BETTER_AUTH_SECRET, serviceId, options.codeAt ?? time);
  const location = options.location === null ? undefined : (options.location ?? atChurch);
  return api("POST", "/checkins", { cookie, body: { token, location } });
}

describe("signing in by QR", () => {
  it("records the worker with the server's time", async () => {
    const choir = await addDepartment("Choir");
    const user = await addUser({ departmentId: choir.id });
    const service = await addService();
    const result = await scan(await signIn(user.phoneNumber), service.id, at("07:21"));
    expect(result.status).toBe(200);
    expect(result.json).toMatchObject({
      already: false,
      status: "on_time",
      minutesLate: null,
      checkedInAt: at("07:21").toISOString(),
      worker: { workerCode: user.workerCode, department: "Choir" },
      lastSundays: [true],
    });
    expect(await db.select().from(attendance)).toMatchObject([
      { userId: user.id, departmentId: choir.id, method: "qr", recordedBy: null },
    ]);
  });

  it("is late only after the cutoff", async () => {
    const service = await addService();
    const onTime = await scan(await signIn((await addUser()).phoneNumber), service.id, at("07:30"));
    const late = await scan(await signIn((await addUser()).phoneNumber), service.id, at("07:42"));
    expect(onTime.json.status).toBe("on_time");
    expect(late.json).toMatchObject({ status: "late", minutesLate: 12 });
  });

  it("ignores a time sent by the phone", async () => {
    const service = await addService();
    const cookie = await signIn((await addUser()).phoneNumber);
    clock.now = at("09:00");
    const { token } = createQrToken(env.BETTER_AUTH_SECRET, service.id, clock.now);
    const { json } = await api("POST", "/checkins", {
      cookie,
      body: { token, location: atChurch, checkedInAt: at("07:00").toISOString() },
    });
    expect(json.checkedInAt).toBe(at("09:00").toISOString());
  });

  it("keeps the first record when someone scans again", async () => {
    const service = await addService();
    const cookie = await signIn((await addUser()).phoneNumber);
    await scan(cookie, service.id, at("07:20"));
    const again = await scan(cookie, service.id, at("07:50"), { location: null });
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({
      already: true,
      status: "on_time",
      checkedInAt: at("07:20").toISOString(),
    });
    expect(await db.$count(attendance)).toBe(1);
  });

  it("records once when scans arrive together", async () => {
    const service = await addService();
    const cookie = await signIn((await addUser()).phoneNumber);
    const results = await Promise.all([1, 2, 3].map(() => scan(cookie, service.id, at("07:20"))));
    expect(results.map((r) => r.json.already).sort()).toEqual([false, true, true]);
    expect(await db.$count(attendance)).toBe(1);
  });

  it("refuses a shared photo of an old code", async () => {
    const service = await addService();
    const cookie = await signIn((await addUser()).phoneNumber);
    const time = at("07:00");
    const result = await scan(cookie, service.id, new Date(time.getTime() + 15_000), {
      codeAt: time,
    });
    expect(result.json.error.code).toBe("qr_expired");
  });

  it("refuses codes that aren't ours", async () => {
    const cookie = await signIn((await addUser()).phoneNumber);
    const result = await api("POST", "/checkins", {
      cookie,
      body: { token: "https://example.com" },
    });
    expect(result.json.error.code).toBe("qr_invalid");
  });

  it("refuses a fresh code from outside the church, or without a location", async () => {
    const service = await addService();
    const cookie = await signIn((await addUser()).phoneNumber);
    const away = await scan(cookie, service.id, at("07:00"), { location: atHome });
    expect(away.json.error.code).toBe("not_at_church");
    const hidden = await scan(cookie, service.id, at("07:00"), { location: null });
    expect(hidden.json.error.code).toBe("location_needed");
    expect(await db.$count(attendance)).toBe(0);
  });

  it("works only while sign-in is open", async () => {
    const service = await addService();
    const cookie = await signIn((await addUser()).phoneNumber);
    for (const time of ["04:59", "12:00"]) {
      expect((await scan(cookie, service.id, at(time))).json.error.code).toBe("service_not_open");
    }
  });

  it("refuses people who aren't approved or signed in", async () => {
    const service = await addService();
    const pending = await signIn((await addUser({ status: "pending" })).phoneNumber);
    expect((await scan(pending, service.id, at("07:00"))).status).toBe(403);
    expect((await scan("", service.id, at("07:00"))).status).toBe(401);
  });

  it("counts a Sunday as missed when any of its services was missed", async () => {
    const user = await addUser();
    const { users } = await import("@cod/db");
    await db.update(users).set({ approvedAt: at("00:00", "2026-12-01") });
    await addService("2026-11-29"); // Before they joined.
    const first = await addService("2026-12-06");
    await addService("2026-12-06", "Second Service");
    const full = await addService("2026-12-13");
    await addService("2026-12-16", "Midweek"); // Not a Sunday.
    const today = await addService();
    await addService(SUNDAY, "Evening Service", "05:00", "20:00"); // Still open.
    for (const s of [first, full]) {
      await db
        .insert(attendance)
        .values({ serviceId: s.id, userId: user.id, status: "on_time", method: "qr" });
    }
    const { json } = await scan(await signIn(user.phoneNumber), today.id, at("07:00"));
    expect(json.lastSundays).toEqual([false, true, true]);
  });
});

describe("signing in by usher", () => {
  const manual = (cookie: string, userId: string, serviceId: string) =>
    api("POST", "/checkins/manual", { cookie, body: { userId, serviceId } });

  it("records who did it, once", async () => {
    const usher = await addUser({ role: "usher" });
    const worker = await addUser();
    const service = await addService();
    const cookie = await signIn(usher.phoneNumber);
    clock.now = at("07:35");
    expect((await manual(cookie, worker.id, service.id)).json).toMatchObject({
      already: false,
      status: "late",
    });
    expect((await manual(cookie, worker.id, service.id)).json.already).toBe(true);
    expect(await db.select().from(attendance)).toMatchObject([
      { userId: worker.id, method: "usher", recordedBy: usher.id },
    ]);
  });

  it("is for ushers and admins only, even HODs are kept out", async () => {
    const choir = await addDepartment("Choir");
    const hod = await addUser({ departmentId: choir.id });
    const { departments } = await import("@cod/db");
    await db.update(departments).set({ hodUserId: hod.id });
    const service = await addService();
    const cookie = await signIn(hod.phoneNumber);
    clock.now = at("07:00");
    expect((await manual(cookie, hod.id, service.id)).status).toBe(403);
    expect(
      (await api("GET", `/workers/search?q=te&serviceId=${service.id}`, { cookie })).status,
    ).toBe(403);
    expect((await api("GET", `/services/${service.id}/qr`, { cookie })).status).toBe(403);
    expect((await api("GET", `/services/${service.id}/live`, { cookie })).status).toBe(403);
  });

  it("refuses inactive workers and closed services", async () => {
    const cookie = await signIn((await addUser({ role: "usher" })).phoneNumber);
    const service = await addService();
    clock.now = at("07:00");
    expect(
      (await manual(cookie, (await addUser({ status: "inactive" })).id, service.id)).status,
    ).toBe(404);
    clock.now = at("13:00");
    expect((await manual(cookie, (await addUser()).id, service.id)).status).toBe(409);
  });

  it("finds workers by ID or name and shows who is in", async () => {
    const usher = await addUser({ role: "usher" });
    const worker = await addUser();
    await addUser({ status: "pending" });
    const service = await addService();
    const cookie = await signIn(usher.phoneNumber);
    clock.now = at("07:00");
    await manual(cookie, worker.id, service.id);
    const search = (q: string) =>
      api("GET", `/workers/search?q=${encodeURIComponent(q)}&serviceId=${service.id}`, { cookie });
    expect((await search(worker.workerCode!.toLowerCase())).json).toMatchObject([
      { id: worker.id, signedInAt: at("07:00").toISOString() },
    ]);
    const byName = (await search("test per")).json;
    expect(byName).toHaveLength(2);
    expect(byName[0]).not.toHaveProperty("phone");
    expect((await search("%%")).json).toEqual([]);
  });
});

describe("entrance screen", () => {
  it("shows a working code and the live feed to the admin", async () => {
    const service = await addService();
    const admin = await signIn((await addUser({ role: "admin" })).phoneNumber);
    const worker = await signIn((await addUser()).phoneNumber);
    clock.now = at("07:40");
    const qr = await api("GET", `/services/${service.id}/qr`, { cookie: admin });
    expect(qr.json.refreshInMs).toBe(10_000);
    const body = { token: qr.json.token, location: atChurch };
    expect((await api("POST", "/checkins", { cookie: worker, body })).status).toBe(200);
    expect(
      (await api("GET", `/services/${service.id}/live`, { cookie: admin })).json,
    ).toMatchObject({
      expected: 2,
      onTime: 0,
      late: 1,
      recent: [{ fullName: "Test Person", status: "late", minutesLate: 10 }],
    });
  });

  it("gives no code to workers or ushers, or before sign-in opens", async () => {
    const service = await addService();
    const worker = await signIn((await addUser()).phoneNumber);
    const admin = await signIn((await addUser({ role: "admin" })).phoneNumber);
    clock.now = at("07:00");
    const usher = await signIn((await addUser({ role: "usher" })).phoneNumber);
    for (const cookie of [worker, usher]) {
      expect((await api("GET", `/services/${service.id}/qr`, { cookie })).status).toBe(403);
      expect((await api("GET", `/services/${service.id}/live`, { cookie })).status).toBe(403);
    }
    clock.now = at("04:00");
    expect((await api("GET", `/services/${service.id}/qr`, { cookie: admin })).status).toBe(409);
  });
});

describe("services", () => {
  const form = {
    name: "First Service",
    date: SUNDAY,
    opens: "05:00",
    starts: "08:00",
    lateAfter: "07:30",
    closes: "12:00",
  };
  const admin = async () => signIn((await addUser({ role: "admin" })).phoneNumber);

  it("lets admins create a weekly run, and nobody else", async () => {
    const cookie = await admin();
    const created = await api("POST", "/services", { cookie, body: { ...form, weeks: 3 } });
    expect(created.json.map((s: { startsAt: string }) => s.startsAt)).toEqual(
      ["2026-12-20", "2026-12-27", "2027-01-03"].map((d) => at("08:00", d).toISOString()),
    );
    const usher = await signIn((await addUser({ role: "usher" })).phoneNumber);
    expect((await api("POST", "/services", { cookie: usher, body: form })).status).toBe(403);
    expect((await api("GET", "/services", { cookie: usher })).status).toBe(403);
  });

  it("applies a changed cutoff to people already signed in", async () => {
    const cookie = await admin();
    const service = await addService();
    await scan(await signIn((await addUser()).phoneNumber), service.id, at("07:40"));
    await api("PUT", `/services/${service.id}`, { cookie, body: { ...form, lateAfter: "07:45" } });
    expect((await db.select().from(attendance))[0]!.status).toBe("on_time");
  });

  it("deletes only unused services", async () => {
    const cookie = await admin();
    const used = await addService();
    const unused = await addService("2026-12-27");
    await scan(cookie, used.id, at("07:00"));
    expect((await api("DELETE", `/services/${used.id}`, { cookie })).json.error.code).toBe(
      "service_in_use",
    );
    expect((await api("DELETE", `/services/${unused.id}`, { cookie })).status).toBe(200);
  });

  it("shows workers today's services and their own sign-in", async () => {
    const service = await addService();
    await addService("2026-12-27");
    const cookie = await signIn((await addUser()).phoneNumber);
    clock.now = at("06:00");
    expect((await api("GET", "/services/today", { cookie })).json).toMatchObject([
      { id: service.id, phase: "open", mine: null },
    ]);
    await scan(cookie, service.id, at("07:00"));
    expect((await api("GET", "/services/today", { cookie })).json[0].mine).toMatchObject({
      status: "on_time",
    });
  });
});

describe("environment", () => {
  const production = {
    DATABASE_URL: "postgres://x",
    PORTAL_URL: "https://a.example",
    BACKOFFICE_URL: "https://b.example",
    BETTER_AUTH_SECRET: "x".repeat(32),
    SMS_PROVIDER: "termii",
    TERMII_API_KEY: "x",
    TERMII_SENDER_ID: "x",
    CHURCH_LATITUDE: "6.5",
    CHURCH_LONGITUDE: "3.4",
  };
  it("assumes production, with the geofence and leader roles off unless set", () => {
    expect(loadEnv(production)).toMatchObject({ NODE_ENV: "production", church: { radius: 150 } });
    expect(loadEnv({ ...production, CHURCH_LATITUDE: "", CHURCH_LONGITUDE: "" })).toMatchObject({
      church: null,
      LEADER_ROLES_ENABLED: false,
    });
    expect(() => loadEnv({ ...production, CHURCH_LATITUDE: "" })).toThrow(/CHURCH/);
  });
  it("has no scan simulator outside development", async () => {
    await addService();
    const cookie = await signIn((await addUser()).phoneNumber);
    clock.now = at("07:00");
    expect((await api("GET", "/dev/qr", { cookie })).status).toBe(404);
  });
});
