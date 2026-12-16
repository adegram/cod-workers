import { departments, sessions, users } from "@cod/db";
import { setUpAdmin } from "@cod/db/setup";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { addDepartment, addUser, db, env, getUser, newPhone, reset, signIn } from "./helpers.ts";

beforeEach(reset);
afterAll(() => db.close());

/** The app as it runs for now: no HODs, no handing out admin access, no geofence. */
const app = createApp({ ...env, LEADER_ROLES_ENABLED: false, church: null }, db, async () => {});

async function api(method: string, path: string, cookie: string, body?: unknown) {
  const response = await app.request(`http://localhost:3000/api${path}`, {
    method,
    headers: { origin: env.PORTAL_URL, cookie, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, json: (await response.json()) as any };
}

describe("backoffice access", () => {
  it("is only for the head pastor and the admin, even if a department has an HOD", async () => {
    const choir = await addDepartment("Choir");
    const hod = await addUser({ departmentId: choir.id });
    await db.update(departments).set({ hodUserId: hod.id }).where(eq(departments.id, choir.id));
    const paths = [
      "/dashboard/overview",
      `/departments/${choir.id}/attendance`,
      "/follow-ups",
      "/excuses",
      "/sign-ups",
      "/reports/attendance.csv?from=2026-12-01&to=2026-12-02",
      "/workers",
      "/departments/manage",
      "/services",
    ];
    const usher = await addUser({ role: "usher" });
    for (const person of [hod, usher]) {
      const cookie = await signIn(person.phoneNumber);
      for (const path of paths) expect((await api("GET", path, cookie)).status, path).toBe(403);
      expect((await api("GET", "/me", cookie)).json.hodOf).toEqual([]);
    }
    for (const role of ["admin", "head_pastor"] as const) {
      const cookie = await signIn((await addUser({ role })).phoneNumber);
      expect((await api("GET", "/dashboard/overview", cookie)).status).toBe(200);
      expect((await api("GET", "/departments/manage", cookie)).json).toMatchObject([{ hod: null }]);
    }
  });

  it("can't be handed out, even by the head pastor", async () => {
    const choir = await addDepartment("Choir");
    const worker = await addUser({ departmentId: choir.id });
    const admin = await addUser({ role: "admin" });
    const cookie = await signIn((await addUser({ role: "head_pastor" })).phoneNumber);
    const hod = await api("PUT", `/departments/${choir.id}/hod`, cookie, { userId: worker.id });
    expect(hod.status).toBe(403);
    const setRole = (id: string, role: string) =>
      api("PUT", `/workers/${id}/role`, cookie, { role });
    expect((await setRole(worker.id, "admin")).status).toBe(403);
    expect((await setRole(admin.id, "worker")).status).toBe(403);
    expect((await setRole(worker.id, "usher")).status).toBe(200);
  });
});

describe("signing in to the backoffice", () => {
  const codes: string[] = [];
  const site = createApp(
    { ...env, LEADER_ROLES_ENABLED: false },
    db,
    async (_, message) => void codes.push(message.slice(0, 6)),
  );
  async function signInAt(url: string, phone: string) {
    const post = (path: string, body: object) =>
      site.request(`http://localhost:4000/api/auth/otp/${path}`, {
        method: "POST",
        headers: {
          origin: url,
          "x-forwarded-host": new URL(url).host,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
    await post("request", { phone });
    return post("verify", { phone, code: codes.at(-1) });
  }

  it("refuses workers, ushers and former HODs without starting a session", async () => {
    const choir = await addDepartment("Choir");
    const hod = await addUser({ departmentId: choir.id });
    await db.update(departments).set({ hodUserId: hod.id }).where(eq(departments.id, choir.id));
    for (const person of [await addUser(), await addUser({ role: "usher" }), hod]) {
      const response = await signInAt(env.BACKOFFICE_URL, person.phoneNumber);
      expect(response.status).toBe(403);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
    expect(await db.$count(sessions)).toBe(0);
  });

  it("lets the head pastor and the admin in, and everyone into the portal", async () => {
    for (const role of ["admin", "head_pastor"] as const) {
      const { phoneNumber } = await addUser({ role });
      expect((await signInAt(env.BACKOFFICE_URL, phoneNumber)).status).toBe(200);
    }
    expect((await signInAt(env.PORTAL_URL, (await addUser()).phoneNumber)).status).toBe(200);
  });
});

describe("setting up the admin", () => {
  it("creates one account, however often it runs", async () => {
    const phone = newPhone();
    await setUpAdmin(db, { name: "Test Admin", phone });
    await setUpAdmin(db, { name: "Test Admin", phone });
    const rows = await db.select().from(users);
    expect(rows).toMatchObject([{ role: "admin", status: "active", phoneNumber: phone }]);
  });

  it("promotes someone who already signed up, but never the head pastor", async () => {
    const pending = await addUser({ status: "pending" });
    await setUpAdmin(db, { name: "Ignored", phone: pending.phoneNumber });
    expect(await getUser(pending.id)).toMatchObject({
      role: "admin",
      status: "active",
      name: "Test Person",
      workerCode: expect.stringMatching(/^COD-/),
    });
    const pastor = await addUser({ role: "head_pastor" });
    await expect(setUpAdmin(db, { name: "X Y", phone: pastor.phoneNumber })).rejects.toThrow(
      /head pastor/,
    );
  });
});
