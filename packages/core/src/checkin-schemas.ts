import { z } from "zod";
import type { AttendanceStatus, ServicePhase } from "./attendance.ts";
import { addDays, fromLocal } from "./time.ts";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time");

const serviceFields = z.object({
  name: z.string().trim().min(2, "Give the service a name").max(80),
  date: z.iso.date("Choose a date"),
  /** Clock times at the parish. All four are on the service's date. */
  opens: time,
  starts: time,
  lateAfter: time,
  closes: time,
});

type ServiceFields = z.output<typeof serviceFields>;
const inOrder = (s: ServiceFields) =>
  s.opens < s.closes &&
  s.opens <= s.starts &&
  s.starts < s.closes &&
  s.opens <= s.lateAfter &&
  s.lateAfter < s.closes;
const orderIssue = {
  path: ["closes"],
  message: "Sign-in must open before the start and late times, and close after them",
};

export const updateServiceSchema = serviceFields.refine(inOrder, orderIssue);
export const createServiceSchema = serviceFields
  .extend({
    /** Creates the same service on this many consecutive weeks. */
    weeks: z.number().int().min(1).max(53).default(1),
  })
  .refine(inOrder, orderIssue);

/** The stored moments for a service, `week` weeks after its date. */
export function serviceTimes(s: ServiceFields, week = 0) {
  const date = addDays(s.date, week * 7);
  return {
    opensAt: fromLocal(date, s.opens),
    startsAt: fromLocal(date, s.starts),
    lateAfter: fromLocal(date, s.lateAfter),
    closesAt: fromLocal(date, s.closes),
  };
}

export const checkInSchema = z.object({
  token: z.string().max(200),
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().min(0),
    })
    .optional(),
});
export const manualCheckInSchema = z.object({ userId: z.uuid(), serviceId: z.uuid() });
export const workerSearchSchema = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters").max(60),
  serviceId: z.uuid(),
});

export type CheckInInput = z.input<typeof checkInSchema>;

// Responses. Moments are ISO strings.

export type Service = {
  id: string;
  name: string;
  opensAt: string;
  startsAt: string;
  lateAfter: string;
  closesAt: string;
  phase: ServicePhase;
};

export type SignedIn = {
  checkedInAt: string;
  status: AttendanceStatus;
  /** Null when on time. */
  minutesLate: number | null;
};

export type TodayService = Service & { mine: SignedIn | null };

export type CheckInResult = SignedIn & {
  /** True when they had signed in before this scan. */
  already: boolean;
  service: Service;
  worker: {
    fullName: string;
    workerCode: string;
    department: string | null;
    position: string | null;
  };
  /** Oldest first, at most 8. True means they attended. */
  lastSundays: boolean[];
};

export type WorkerMatch = {
  id: string;
  fullName: string;
  workerCode: string;
  department: string | null;
  signedInAt: string | null;
};

export type QrCode = { token: string; refreshInMs: number };

export type LiveFeed = {
  service: Service;
  expected: number;
  onTime: number;
  late: number;
  recent: (SignedIn & {
    id: string;
    fullName: string;
    workerCode: string;
    department: string | null;
  })[];
};
