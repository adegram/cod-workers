import type { AttendanceStatus, ServicePhase } from "./attendance.ts";
import { addDays, isSunday } from "./time.ts";

/** How one service went for one worker. "waiting" means sign-in hasn't closed yet. */
export type Outcome = AttendanceStatus | "absent" | "excused" | "waiting";

export function outcomeOf(
  attended: AttendanceStatus | null | undefined,
  hasApprovedExcuse: boolean,
  phase: ServicePhase,
): Outcome {
  if (attended) return attended;
  if (hasApprovedExcuse) return "excused";
  return phase === "closed" ? "absent" : "waiting";
}

export const isPresent = (outcome: Outcome) => outcome === "on_time" || outcome === "late";

export type SundayResult = { date: string; result: "attended" | "excused" | "absent" };

/**
 * One result per Sunday, oldest first. Missing any of a Sunday's services is an absence
 * for the whole day, unless every service they missed was excused. Other weekdays and
 * services that haven't closed don't count.
 */
export function sundayResults(services: { date: string; outcome: Outcome }[]): SundayResult[] {
  const days = new Map<string, SundayResult["result"]>();
  for (const { date, outcome } of services) {
    if (!isSunday(date) || outcome === "waiting") continue;
    const result = isPresent(outcome) ? "attended" : outcome === "excused" ? "excused" : "absent";
    const worst = { attended: 0, excused: 1, absent: 2 };
    const before = days.get(date);
    if (!before || worst[result] > worst[before]) days.set(date, result);
  }
  return [...days]
    .map(([date, result]) => ({ date, result }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Needs follow-up from this many Sundays in a row. */
export const FOLLOW_UP_AFTER = 3;

/** The latest unbroken run of absent Sundays. An approved excuse ends the run. */
export function missedInARow(sundays: SundayResult[]): SundayResult[] {
  const lastGood = sundays.findLastIndex((s) => s.result !== "absent");
  return sundays.slice(lastGood + 1);
}

/** 52 or 53. */
export function sundaysInYear(year: number): number {
  let date = `${year}-01-01`;
  while (!isSunday(date)) date = addDays(date, 1);
  let n = 0;
  for (; date.startsWith(`${year}-`); date = addDays(date, 7)) n++;
  return n;
}

export const percent = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 100) : null;
