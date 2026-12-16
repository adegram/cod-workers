import { addDays, fromLocal } from "@cod/core";
import { attendance, departments, excuses, followUps, services, users } from "@cod/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  addDepartment,
  addUser,
  api,
  clock,
  db,
  getUser,
  newPhone,
  reset,
  signIn,
} from "./helpers.ts";

beforeEach(reset);
afterAll(() => db.close());

const at = (date: string, time: string) => fromLocal(date, time);
const LAST = "2026-12-20";
const afterwards = at(LAST, "13:00");

async function addService(date: string, name = "First Service") {
  const [row] = await db
    .insert(services)
    .values({
      name,
      opensAt: at(date, "05:00"),
      startsAt: at(date, "08:00"),
      lateAfter: at(date, "07:30"),
      closesAt: at(date, "12:00"),
    })
    .returning();
  return row!;
}
const attend = (
  service: { id: string; startsAt: Date },
  user: { id: string; departmentId: string | null },
  status: "on_time" | "late" = "on_time",
) =>
  db.insert(attendance).values({
    serviceId: service.id,
    userId: user.id,
    departmentId: user.departmentId,
    checkedInAt: service.startsAt,
    status,
    method: "qr",
  });

/** A choir with an HOD and two members, a drama worker, and an admin. */
async function parish() {
  const choir = await addDepartment("Choir");
  const drama = await addDepartment("Drama");
  const hod = await addUser({ departmentId: choir.id });
  await db.update(departments).set({ hodUserId: hod.id }).where(eq(departments.id, choir.id));
  return {
    choir,
    drama,
    hod,
    ada: await addUser({ departmentId: choir.id }),
    ben: await addUser({ departmentId: choir.id }),
    dan: await addUser({ departmentId: drama.id }),
    admin: await addUser({ role: "admin", departmentId: drama.id }),
  };
}

describe("my record", () => {
  it("counts services for 3 months and Sundays for the year", async () => {
    const { ada } = await parish();
    const old = await addService("2026-02-01");
    const first = await addService("2026-12-06");
    const second = await addService("2026-12-06", "Second Service");
    const third = await addService("2026-12-13");
    await addService(LAST);
    await attend(old, ada);
    await attend(first, ada);
    await attend(third, ada, "late");
    await db.insert(excuses).values({
      serviceId: second.id,
      userId: ada.id,
      reason: "Travelling",
      status: "approved",
    });
    const cookie = await signIn(ada.phoneNumber);
    clock.now = afterwards;
    const recent = (await api("GET", "/me/attendance", { cookie })).json;
    expect(recent).toMatchObject({
      attended: 2,
      outOf: 4,
      late: 1,
      excused: 1,
      onTimePercent: 50,
      month: { name: "December", attended: 2, outOf: 4 },
    });
    expect(recent.services.map((s: { outcome: string }) => s.outcome).sort()).toEqual(
      ["absent", "excused", "late", "on_time"].sort(),
    );
    // Missing the second service, even excused, means 6 December wasn't fully attended.
    expect((await api("GET", "/me/attendance?period=year", { cookie })).json).toMatchObject({
      attended: 2,
      outOf: 52,
    });
  });
});

describe("excuses", () => {
  const send = (cookie: string, serviceId: string, reason = "Travelling") =>
    api("POST", "/excuses", { cookie, body: { serviceId, reason } });

  it("goes to the worker's own HOD or an admin, and nobody else", async () => {
    const { hod, ada, dan } = await parish();
    const service = await addService(LAST);
    clock.now = at("2026-12-18", "09:00");
    const worker = await signIn(ada.phoneNumber);
    expect((await send(worker, service.id)).status).toBe(201);
    await send(await signIn(dan.phoneNumber), service.id);

    const cookie = await signIn(hod.phoneNumber);
    const list = (await api("GET", "/excuses", { cookie })).json;
    expect(list).toMatchObject([{ worker: { id: ada.id }, status: "pending" }]);
    expect(list).toHaveLength(1);

    const [dans] = await db.select().from(excuses).where(eq(excuses.userId, dan.id));
    const body = { status: "approved" };
    expect((await api("PATCH", `/excuses/${dans!.id}`, { cookie, body })).status).toBe(404);
    expect((await api("PATCH", `/excuses/${list[0].id}`, { cookie, body })).status).toBe(200);
    expect((await api("GET", "/excuses", { cookie: worker })).status).toBe(403);
    expect((await api("PATCH", `/excuses/${list[0].id}`, { cookie: worker, body })).status).toBe(
      403,
    );
  });

  it("must come before the service, and can't change once decided", async () => {
    const { ada, admin } = await parish();
    const service = await addService(LAST);
    const cookie = await signIn(ada.phoneNumber);
    clock.now = at("2026-12-18", "09:00");
    await send(cookie, service.id);
    expect((await send(cookie, service.id, "Unwell")).status).toBe(201);
    const [excuse] = await db.select().from(excuses);
    expect(excuse!.reason).toBe("Unwell");
    await api("PATCH", `/excuses/${excuse!.id}`, {
      cookie: await signIn(admin.phoneNumber),
      body: { status: "declined" },
    });
    expect((await send(cookie, service.id)).json.error.code).toBe("already_decided");
    clock.now = at(LAST, "08:00");
    expect((await send(cookie, service.id)).json.error.code).toBe("too_late");
  });

  it("can't be decided by the person who sent it", async () => {
    const { hod } = await parish();
    const service = await addService(LAST);
    const cookie = await signIn(hod.phoneNumber);
    clock.now = at("2026-12-18", "09:00");
    await send(cookie, service.id);
    const [excuse] = await db.select().from(excuses);
    const result = await api("PATCH", `/excuses/${excuse!.id}`, {
      cookie,
      body: { status: "approved" },
    });
    expect(result.json.error.code).toBe("own_excuse");
  });
});

describe("overview and department view", () => {
  it("adds up for admins, and shows HODs only their own department", async () => {
    const { choir, drama, hod, ada, ben, dan, admin } = await parish();
    const before = await addService("2026-12-13");
    const service = await addService(LAST);
    await attend(before, ada);
    await attend(service, hod);
    await attend(service, ada, "late");
    await attend(service, dan);
    await db.insert(excuses).values({
      serviceId: service.id,
      userId: ben.id,
      reason: "Unwell",
      status: "approved",
    });
    const adminCookie = await signIn(admin.phoneNumber);
    const hodCookie = await signIn(hod.phoneNumber);
    clock.now = afterwards;

    const all = (await api("GET", "/dashboard/overview", { cookie: adminCookie })).json;
    expect(all.service.id).toBe(service.id);
    expect(all.totals).toMatchObject({
      expected: 5,
      present: 3,
      late: 1,
      absent: 2,
      excused: 1,
      percent: 60,
    });
    expect(all.change).toBe(40);
    expect(all.trend.map((t: { percent: number }) => t.percent)).toEqual([20, 60]);
    expect(all.departments.map((d: { name: string }) => d.name)).toEqual(["Choir", "Drama"]);

    const mine = (await api("GET", "/dashboard/overview", { cookie: hodCookie })).json;
    expect(mine.totals.expected).toBe(3);
    expect(mine.departments).toHaveLength(1);

    const view = (await api("GET", `/departments/${choir.id}/attendance`, { cookie: hodCookie }))
      .json;
    expect(view.workers.map((w: { outcome: string }) => w.outcome)).toEqual([
      "excused",
      "late",
      "on_time",
    ]);
    expect(
      (await api("GET", `/departments/${drama.id}/attendance`, { cookie: hodCookie })).status,
    ).toBe(403);
    const worker = await signIn(ada.phoneNumber);
    expect((await api("GET", "/dashboard/overview", { cookie: worker })).status).toBe(403);
    expect(
      (await api("GET", `/departments/${choir.id}/attendance`, { cookie: worker })).status,
    ).toBe(403);
  });

  it("doesn't expect people before they joined or after they left", async () => {
    const { ada, ben, admin } = await parish();
    const service = await addService("2026-12-13");
    const later = await addService(LAST);
    await db
      .update(users)
      .set({ approvedAt: at("2026-12-15", "09:00") })
      .where(eq(users.id, ada.id));
    await db
      .update(users)
      .set({ status: "inactive", deactivatedAt: at("2026-12-16", "09:00") })
      .where(eq(users.id, ben.id));
    const cookie = await signIn(admin.phoneNumber);
    clock.now = afterwards;
    const expected = async (id: string) =>
      (await api("GET", `/dashboard/overview?serviceId=${id}`, { cookie })).json.totals.expected;
    expect(await expected(service.id)).toBe(4);
    expect(await expected(later.id)).toBe(4);
  });

  it("calls nobody absent while sign-in is still open", async () => {
    const { admin } = await parish();
    await addService(LAST);
    const cookie = await signIn(admin.phoneNumber);
    clock.now = at(LAST, "09:00");
    const { totals } = (await api("GET", "/dashboard/overview", { cookie })).json;
    expect(totals).toMatchObject({ absent: 0, waiting: 5 });
  });
});

describe("follow-ups", () => {
  it("lists 3 Sundays missed in a row, scoped, until they come back", async () => {
    const { hod, ada, ben, dan, admin } = await parish();
    const dates = [-21, -14, -7, 0].map((d) => addDays(LAST, d));
    const held = [];
    for (const date of dates) held.push(await addService(date));
    for (const s of held) {
      await attend(s, hod);
      await attend(s, admin);
    }
    await attend(held[0]!, ada); // Then missed three.
    await db.insert(excuses).values({
      serviceId: held[2]!.id,
      userId: ben.id,
      reason: "Travelling",
      status: "approved",
    });
    const hodCookie = await signIn(hod.phoneNumber);
    const adminCookie = await signIn(admin.phoneNumber);
    const adaCookie = await signIn(ada.phoneNumber);
    clock.now = afterwards;
    const list = async (cookie: string) => (await api("GET", "/follow-ups", { cookie })).json;

    expect(await list(hodCookie)).toMatchObject([{ id: ada.id, missed: 3, contacted: null }]);
    expect((await list(adminCookie)).map((r: { id: string }) => r.id)).toEqual([dan.id, ada.id]);

    const contact = (cookie: string, userId: string) =>
      api("POST", "/follow-ups", { cookie, body: { userId, note: "Will be back" } });
    expect((await contact(hodCookie, dan.id)).status).toBe(404);
    expect((await contact(adaCookie, ada.id)).status).toBe(403);
    expect((await contact(hodCookie, ada.id)).status).toBe(201);
    expect(await list(hodCookie)).toMatchObject([{ contacted: { note: "Will be back" } }]);
    expect(await db.$count(followUps)).toBe(1);

    await attend(held[3]!, ada);
    expect(await list(hodCookie)).toEqual([]);
  });
});

describe("report", () => {
  it("is scoped, and defuses spreadsheet formulas", async () => {
    const { hod, ada } = await parish();
    await db.update(users).set({ name: '=HYPERLINK("x") Ada' }).where(eq(users.id, ada.id));
    await attend(await addService(LAST), ada);
    const cookie = await signIn(hod.phoneNumber);
    clock.now = afterwards;
    const { app } = await import("./helpers.ts");
    const get = (range: string) =>
      app.request(`http://localhost:3000/api/reports/attendance.csv?${range}`, {
        headers: { cookie },
      });
    const text = await (await get(`from=${LAST}&to=${LAST}`)).text();
    expect(text.trim().split("\r\n")).toHaveLength(4); // Header and the choir.
    expect(text).toContain(`"'=HYPERLINK(""x"") Ada"`);
    expect(text).not.toContain("Drama");
    expect((await get("from=2024-01-01&to=2026-01-01")).status).toBe(400);
  });
});

describe("managing workers", () => {
  const form = (departmentId: string, phone = newPhone()) => ({
    fullName: "Grace Etim",
    phone,
    departmentId,
  });

  it("adds an active worker with a Worker ID", async () => {
    const { admin, choir, hod } = await parish();
    const cookie = await signIn(admin.phoneNumber);
    const body = { ...form(choir.id), consent: true };
    const added = await api("POST", "/workers", { cookie, body });
    expect(added.status).toBe(201);
    expect(added.json.workerCode).toMatch(/^COD-\d{4}$/);
    expect((await api("POST", "/workers", { cookie, body })).json.error.code).toBe("phone_taken");
    await signIn(body.phone);
    const hodCookie = await signIn(hod.phoneNumber);
    expect((await api("GET", "/workers", { cookie: hodCookie })).status).toBe(403);
    expect((await api("POST", "/workers", { cookie: hodCookie, body })).status).toBe(403);
  });

  it("stops admins taking over other admins or the head pastor", async () => {
    const { admin, choir } = await parish();
    const pastor = await addUser({ role: "head_pastor" });
    const other = await addUser({ role: "admin" });
    const cookie = await signIn(admin.phoneNumber);
    for (const target of [pastor, other]) {
      const path = `/workers/${target.id}`;
      expect((await api("PUT", path, { cookie, body: form(choir.id) })).status).toBe(403);
      const status = { cookie, body: { status: "inactive" } };
      expect((await api("PUT", `${path}/status`, status)).status).toBe(403);
      expect((await getUser(target.id)).phoneNumber).toBe(target.phoneNumber);
    }
  });

  it("signs a worker out when their phone changes or they're deactivated", async () => {
    const { admin, ada, choir } = await parish();
    const cookie = await signIn(admin.phoneNumber);
    const before = await signIn(ada.phoneNumber);
    const phone = newPhone();
    await api("PUT", `/workers/${ada.id}`, { cookie, body: form(choir.id, phone) });
    expect((await api("GET", "/me", { cookie: before })).status).toBe(401);

    const after = await signIn(phone);
    const set = (status: string) =>
      api("PUT", `/workers/${ada.id}/status`, { cookie, body: { status } });
    expect((await set("inactive")).status).toBe(200);
    expect((await api("GET", "/me", { cookie: after })).status).toBe(401);
    expect((await set("active")).status).toBe(200);
    expect((await getUser(ada.id)).deactivatedAt).toBeNull();
  });
});

describe("managing departments", () => {
  it("adds, renames and deletes only empty ones", async () => {
    const { admin, choir, hod } = await parish();
    const cookie = await signIn(admin.phoneNumber);
    const add = (name: string) => api("POST", "/departments", { cookie, body: { name } });
    expect((await add("Car Park")).status).toBe(201);
    expect((await add("Choir")).json.error.code).toBe("name_taken");
    const rows = (await api("GET", "/departments/manage", { cookie })).json;
    expect(rows).toMatchObject([
      { name: "Car Park", hod: null, workers: 0 },
      { name: "Choir", hod: { id: hod.id }, workers: 3 },
      { name: "Drama", workers: 2 },
    ]);
    const remove = (id: string) => api("DELETE", `/departments/${id}`, { cookie });
    expect((await remove(choir.id)).json.error.code).toBe("department_in_use");
    expect((await remove(rows[0].id)).status).toBe(200);
    const hodCookie = await signIn(hod.phoneNumber);
    expect((await api("GET", "/departments/manage", { cookie: hodCookie })).status).toBe(403);
  });
});
