import { departments, users } from "@cod/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addDepartment, addUser, api, db, getUser, reset, signIn } from "./helpers.ts";

beforeEach(reset);
afterAll(() => db.close());

/** Choir and Media, each with an HOD and one pending sign-up, plus one under Others. */
async function church() {
  const choir = await addDepartment("Choir");
  const media = await addDepartment("Media");
  const choirHod = await addUser({ departmentId: choir.id });
  const mediaHod = await addUser({ departmentId: media.id });
  await db.update(departments).set({ hodUserId: choirHod.id }).where(eq(departments.id, choir.id));
  await db.update(departments).set({ hodUserId: mediaHod.id }).where(eq(departments.id, media.id));
  return {
    choir,
    media,
    choirHod,
    mediaHod,
    pastor: await addUser({ role: "head_pastor" }),
    admin: await addUser({ role: "admin" }),
    usher: await addUser({ role: "usher", departmentId: choir.id }),
    worker: await addUser({ departmentId: choir.id }),
    choirPending: await addUser({ status: "pending", departmentId: choir.id }),
    mediaPending: await addUser({ status: "pending", departmentId: media.id }),
    otherPending: await addUser({ status: "pending" }),
  };
}

const approve = (id: string, cookie: string, body: object = {}) =>
  api("POST", `/sign-ups/${id}/approve`, { body, cookie });
const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();

describe("sign-up approvals", () => {
  it("shows an HOD only their own department", async () => {
    const c = await church();
    const { json } = await api("GET", "/sign-ups", {
      cookie: await signIn(c.choirHod.phoneNumber),
    });
    expect(ids(json)).toEqual([c.choirPending.id]);
  });

  it.each(["admin", "pastor"] as const)("shows the %s everyone", async (who) => {
    const c = await church();
    const { json } = await api("GET", "/sign-ups", { cookie: await signIn(c[who].phoneNumber) });
    expect(ids(json)).toEqual(ids([c.choirPending, c.mediaPending, c.otherPending]));
  });

  it.each(["worker", "usher"] as const)("keeps %ss out", async (who) => {
    const c = await church();
    const cookie = await signIn(c[who].phoneNumber);
    expect((await api("GET", "/sign-ups", { cookie })).status).toBe(403);
    expect((await approve(c.choirPending.id, cookie)).status).toBe(403);
  });

  it("gives the worker an ID on approval", async () => {
    const c = await church();
    const result = await approve(c.choirPending.id, await signIn(c.choirHod.phoneNumber));
    expect(result.json.workerCode).toMatch(/^COD-\d{4}$/);
    expect(await getUser(c.choirPending.id)).toMatchObject({
      status: "active",
      workerCode: result.json.workerCode,
      approvedBy: c.choirHod.id,
    });
  });

  it("stops an HOD approving or declining for another department", async () => {
    const c = await church();
    const cookie = await signIn(c.choirHod.phoneNumber);
    for (const person of [c.mediaPending, c.otherPending]) {
      expect((await approve(person.id, cookie)).status).toBe(404);
      expect((await api("POST", `/sign-ups/${person.id}/decline`, { cookie })).status).toBe(404);
      expect((await getUser(person.id)).status).toBe("pending");
    }
    expect((await approve(c.choirPending.id, cookie, { departmentId: c.media.id })).status).toBe(
      403,
    );
  });

  it("makes an admin choose a department for Others", async () => {
    const c = await church();
    const cookie = await signIn(c.admin.phoneNumber);
    expect((await approve(c.otherPending.id, cookie)).json.error.code).toBe("needs_department");
    expect((await approve(c.otherPending.id, cookie, { departmentId: c.media.id })).status).toBe(
      200,
    );
    expect((await getUser(c.otherPending.id)).departmentId).toBe(c.media.id);
  });

  it("approves once when two leaders tap together", async () => {
    const c = await church();
    const cookies = [await signIn(c.admin.phoneNumber), await signIn(c.choirHod.phoneNumber)];
    const results = await Promise.all(cookies.map((k) => approve(c.choirPending.id, k)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 404]);
  });

  it("declines", async () => {
    const c = await church();
    const cookie = await signIn(c.choirHod.phoneNumber);
    expect((await api("POST", `/sign-ups/${c.choirPending.id}/decline`, { cookie })).status).toBe(
      200,
    );
    expect((await getUser(c.choirPending.id)).status).toBe("declined");
  });
});

describe("access control", () => {
  const setHod = (departmentId: string, userId: string | null, cookie: string) =>
    api("PUT", `/departments/${departmentId}/hod`, { body: { userId }, cookie });
  const setRole = (id: string, role: string, cookie: string) =>
    api("PUT", `/workers/${id}/role`, { body: { role }, cookie });

  it("lets only the head pastor appoint and remove HODs, at once", async () => {
    const c = await church();
    const worker = await signIn(c.worker.phoneNumber);
    for (const who of [c.admin, c.choirHod, c.usher]) {
      const cookie = await signIn(who.phoneNumber);
      expect((await setHod(c.choir.id, c.worker.id, cookie)).status).toBe(403);
    }
    const pastor = await signIn(c.pastor.phoneNumber);
    expect((await setHod(c.choir.id, c.worker.id, pastor)).status).toBe(200);
    expect((await api("GET", "/sign-ups", { cookie: worker })).status).toBe(200);
    await setHod(c.choir.id, null, pastor);
    expect((await api("GET", "/sign-ups", { cookie: worker })).status).toBe(403);
  });

  it("won't appoint someone who isn't active", async () => {
    const c = await church();
    const pastor = await signIn(c.pastor.phoneNumber);
    expect((await setHod(c.choir.id, c.choirPending.id, pastor)).status).toBe(404);
  });

  it("lets only the head pastor grant and remove admin", async () => {
    const c = await church();
    const admin = await signIn(c.admin.phoneNumber);
    const pastor = await signIn(c.pastor.phoneNumber);
    expect((await setRole(c.worker.id, "admin", admin)).status).toBe(403);
    expect((await setRole(c.admin.id, "worker", admin)).status).toBe(403);
    expect((await setRole(c.worker.id, "usher", admin)).status).toBe(200);
    expect((await setRole(c.choirHod.id, "admin", pastor)).status).toBe(200);
    expect((await setRole(c.admin.id, "worker", pastor)).status).toBe(200);
    expect((await api("GET", "/sign-ups", { cookie: admin })).status).toBe(403);
  });

  it("protects the head pastor's role", async () => {
    const c = await church();
    const pastor = await signIn(c.pastor.phoneNumber);
    expect((await setRole(c.pastor.id, "worker", pastor)).status).toBe(403);
    expect((await setRole(c.worker.id, "head_pastor", pastor)).status).toBe(400);
  });

  it("cuts off a deactivated leader who is still signed in", async () => {
    const c = await church();
    const cookie = await signIn(c.admin.phoneNumber);
    await db.update(users).set({ status: "inactive" }).where(eq(users.id, c.admin.id));
    expect((await api("GET", "/sign-ups", { cookie })).json.error.code).toBe("not_active");
  });

  it("blocks cross-site form posts", async () => {
    const { app } = await import("./helpers.ts");
    const response = await app.request("http://localhost:3000/api/auth/sign-out", {
      method: "POST",
      headers: { origin: "https://evil.example", "content-type": "text/plain" },
    });
    expect(response.status).toBe(403);
  });
});
