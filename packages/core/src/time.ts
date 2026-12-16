import { parish } from "./parish.ts";

const parts = (at: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: parish.timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;

/** The parish's calendar date, as YYYY-MM-DD. */
export function localDate(at: Date): string {
  const p = parts(at);
  return `${p.year}-${p.month}-${p.day}`;
}

/** The parish's clock time, as HH:MM. */
export function localTime(at: Date): string {
  const p = parts(at);
  return `${p.hour}:${p.minute}`;
}

/** A date and clock time at the parish, as an exact moment. */
export function fromLocal(date: string, time: string): Date {
  const asUtc = new Date(`${date}T${time}:00Z`);
  const p = parts(asUtc);
  const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
  return new Date(asUtc.getTime() - (shown - asUtc.getTime()));
}

/** Calendar arithmetic on YYYY-MM-DD, with no time zone involved. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const isSunday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 0;

/** 7:42 AM */
export const formatTime = (at: Date | string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: parish.timezone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(at));

/** Sun 20 Dec, or Sunday, 20 December 2026 */
export function formatDate(at: Date | string, style: "short" | "long" = "short"): string {
  const long = style === "long";
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: parish.timezone,
      weekday: style,
      day: "numeric",
      month: style,
      year: "numeric",
    })
      .formatToParts(new Date(at))
      .map((x) => [x.type, x.value]),
  ) as Record<string, string>;
  return long ? `${p.weekday}, ${p.day} ${p.month} ${p.year}` : `${p.weekday} ${p.day} ${p.month}`;
}

/** 20 Dec */
export const formatDay = (at: Date | string) => formatDate(at).split(" ").slice(1).join(" ");
