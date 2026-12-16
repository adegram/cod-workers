import { describe, expect, it } from "vitest";
import {
  attendanceStatus,
  createServiceSchema,
  formatDate,
  formatTime,
  fromLocal,
  isAtChurch,
  localDate,
  minutesLate,
  servicePhase,
  serviceTimes,
} from "../src/index.ts";
import { createQrToken, verifyQrToken } from "../src/qr.ts";

describe("QR tokens", () => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const start = new Date("2026-12-20T06:00:00.000Z");
  const after = (ms: number) => new Date(start.getTime() + ms);
  const { token, refreshInMs } = createQrToken("secret", id, start);

  it("changes every 10 seconds", () => {
    expect(refreshInMs).toBe(10_000);
    expect(createQrToken("secret", id, after(9_999)).token).toBe(token);
    expect(createQrToken("secret", id, after(10_000)).token).not.toBe(token);
  });
  it("works for its 10 seconds plus 5 of grace, then expires", () => {
    expect(verifyQrToken("secret", token, start)).toEqual({ ok: true, serviceId: id });
    expect(verifyQrToken("secret", token, after(14_999)).ok).toBe(true);
    expect(verifyQrToken("secret", token, after(15_000))).toEqual({ ok: false, reason: "expired" });
  });
  it("refuses codes from the future", () => {
    const next = createQrToken("secret", id, after(10_000)).token;
    expect(verifyQrToken("secret", next, start).ok).toBe(false);
  });
  it("refuses tampered and foreign codes", () => {
    const [service, window, signature] = token.split(".");
    for (const bad of [
      `${service}.${Number(window) + 1}.${signature}`,
      `1${service!.slice(1)}.${window}.${signature}`,
      createQrToken("other secret", id, start).token,
      "https://example.com",
      "",
    ]) {
      expect(verifyQrToken("secret", bad, start)).toEqual({ ok: false, reason: "invalid" });
    }
  });
});

describe("late cutoff", () => {
  const cutoff = fromLocal("2026-12-20", "07:30");
  const at = (ms: number) => new Date(cutoff.getTime() + ms);
  it("is on time at exactly 7:30 and late after", () => {
    expect(attendanceStatus(at(0), cutoff)).toBe("on_time");
    expect(attendanceStatus(at(1), cutoff)).toBe("late");
  });
  it("counts minutes late", () => {
    expect(minutesLate(at(1), cutoff)).toBe(1);
    expect(minutesLate(at(12 * 60_000 + 30_000), cutoff)).toBe(12);
  });
});

it("opens and closes by the clock", () => {
  const service = { opensAt: new Date(1000), closesAt: new Date(2000) };
  expect([999, 1000, 1999, 2000].map((t) => servicePhase(service, new Date(t)))).toEqual([
    "upcoming",
    "open",
    "open",
    "closed",
  ]);
});

describe("geofence", () => {
  const church = { latitude: 6.5, longitude: 3.4, radius: 150 };
  /** Degrees of latitude per metre. */
  const north = (metres: number, accuracy: number) => ({
    latitude: 6.5 + metres / 111_195,
    longitude: 3.4,
    accuracy,
  });
  it("accepts inside the radius", () => expect(isAtChurch(north(140, 0), church)).toBe(true));
  it("refuses outside it", () => expect(isAtChurch(north(160, 0), church)).toBe(false));
  it("allows for an unsure phone", () => expect(isAtChurch(north(200, 60), church)).toBe(true));
  it("doesn't let a phone claim to be hopelessly unsure", () =>
    expect(isAtChurch(north(5_000, 50_000), church)).toBe(false));
});

describe("parish time", () => {
  it("is Lagos time, whatever the server's zone", () => {
    expect(fromLocal("2026-12-20", "07:30").toISOString()).toBe("2026-12-20T06:30:00.000Z");
    expect(localDate(new Date("2026-12-19T23:30:00Z"))).toBe("2026-12-20");
    expect(formatTime("2026-12-20T06:42:00Z")).toBe("7:42 AM");
    expect(formatDate("2026-12-20T06:42:00Z")).toBe("Sun 20 Dec");
    expect(formatDate("2026-12-20T06:42:00Z", "long")).toBe("Sunday, 20 December 2026");
  });
});

describe("service form", () => {
  const form = {
    name: "First Service",
    date: "2026-12-20",
    opens: "05:00",
    starts: "08:00",
    lateAfter: "07:30",
    closes: "12:00",
  };
  it("repeats weekly", () =>
    expect(serviceTimes(createServiceSchema.parse(form), 2).startsAt.toISOString()).toBe(
      "2027-01-03T07:00:00.000Z",
    ));
  it("lets a service start before the cutoff", () =>
    expect(
      createServiceSchema.safeParse({ ...form, opens: "04:00", starts: "05:00" }).success,
    ).toBe(true));
  it("refuses times out of order", () => {
    for (const bad of [{ opens: "09:00" }, { closes: "07:00" }, { lateAfter: "12:30" }]) {
      expect(createServiceSchema.safeParse({ ...form, ...bad }).success).toBe(false);
    }
  });
});
