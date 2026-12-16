export type AttendanceStatus = "on_time" | "late";
export type ServicePhase = "upcoming" | "open" | "closed";

/** On time up to and including the cutoff. */
export const attendanceStatus = (checkedInAt: Date, lateAfter: Date): AttendanceStatus =>
  checkedInAt.getTime() <= lateAfter.getTime() ? "on_time" : "late";

/** Whole minutes past the cutoff, at least 1 for anyone late. */
export const minutesLate = (checkedInAt: Date, lateAfter: Date) =>
  Math.max(1, Math.floor((checkedInAt.getTime() - lateAfter.getTime()) / 60_000));

export function servicePhase(service: { opensAt: Date; closesAt: Date }, now: Date): ServicePhase {
  if (now < service.opensAt) return "upcoming";
  return now < service.closesAt ? "open" : "closed";
}

export type Coordinates = { latitude: number; longitude: number };

/** Phones report how unsure they are; we allow for that, but only up to this much. */
export const MAX_ACCURACY_ALLOWANCE_M = 100;

export function distanceMetres(a: Coordinates, b: Coordinates): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const isAtChurch = (
  phone: Coordinates & { accuracy: number },
  church: Coordinates & { radius: number },
) =>
  distanceMetres(phone, church) <=
  church.radius + Math.min(phone.accuracy, MAX_ACCURACY_ALLOWANCE_M);
