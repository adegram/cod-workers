import { describe, expect, it } from "vitest";
import {
  canEditWorker,
  missedInARow,
  outcomeOf,
  sundayResults,
  sundaysInYear,
} from "../src/index.ts";

describe("Sunday results", () => {
  it("makes the day an absence when any service is missed without an excuse", () => {
    expect(
      sundayResults([
        { date: "2026-12-06", outcome: "on_time" },
        { date: "2026-12-06", outcome: "absent" },
        { date: "2026-12-13", outcome: "late" },
        { date: "2026-12-13", outcome: "excused" },
        { date: "2026-12-16", outcome: "absent" }, // Midweek.
        { date: "2026-12-20", outcome: "waiting" },
      ]),
    ).toEqual([
      { date: "2026-12-06", result: "absent" },
      { date: "2026-12-13", result: "excused" },
    ]);
  });

  it("counts only the latest unbroken run of absences", () => {
    const run = (...results: ("attended" | "excused" | "absent")[]) =>
      missedInARow(results.map((result, i) => ({ date: `2026-01-0${i + 1}`, result }))).length;
    expect(run("absent", "attended", "absent", "absent")).toBe(2);
    expect(run("absent", "absent", "excused", "absent")).toBe(1);
    expect(run("absent", "absent", "attended")).toBe(0);
    expect(run("absent", "absent", "absent")).toBe(3);
    expect(run()).toBe(0);
  });

  it("knows 52 and 53 Sunday years", () => {
    expect(sundaysInYear(2026)).toBe(52);
    expect(sundaysInYear(2023)).toBe(53);
  });

  it("only calls someone absent once the service has closed", () => {
    expect(outcomeOf(null, false, "open")).toBe("waiting");
    expect(outcomeOf(null, false, "closed")).toBe("absent");
    expect(outcomeOf(null, true, "closed")).toBe("excused");
    expect(outcomeOf("late", true, "closed")).toBe("late");
  });
});

it("protects admins and the head pastor from other admins", () => {
  const admin = { id: "a", role: "admin" } as const;
  const pastor = { id: "p", role: "head_pastor" } as const;
  expect(canEditWorker(admin, { id: "w", role: "usher" })).toBe(true);
  expect(canEditWorker(admin, { id: "b", role: "admin" })).toBe(false);
  expect(canEditWorker(admin, pastor)).toBe(false);
  expect(canEditWorker(admin, admin)).toBe(true);
  expect(canEditWorker(pastor, admin)).toBe(true);
  expect(canEditWorker({ id: "w", role: "worker" }, { id: "w", role: "worker" })).toBe(false);
});
