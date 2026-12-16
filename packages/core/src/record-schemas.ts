import { z } from "zod";
import type { Outcome } from "./records.ts";
import type { Role, UserStatus } from "./roles.ts";
import { type DepartmentOption, workerFields } from "./schemas.ts";
import type { Service } from "./checkin-schemas.ts";

export const recordPeriodSchema = z.object({ period: z.enum(["3m", "year"]).default("3m") });
export const serviceQuerySchema = z.object({ serviceId: z.uuid().optional() });

export const sendExcuseSchema = z.object({
  serviceId: z.uuid("Choose a service"),
  reason: z.string().trim().min(3, "Say why you can't come").max(300),
});
export const decideExcuseSchema = z.object({ status: z.enum(["approved", "declined"]) });
export const followUpSchema = z.object({
  userId: z.uuid(),
  note: z.string().trim().max(500).optional(),
});

/** Admins adding a worker by hand. They're active straight away. */
export const addWorkerSchema = workerFields.extend({
  consent: z.literal(true, "Confirm they agree to how their data is used"),
});
export const editWorkerSchema = workerFields;
export const workerStatusSchema = z.object({ status: z.enum(["active", "inactive"]) });
export const workerListSchema = z.object({
  q: z.string().trim().max(60).default(""),
  departmentId: z.uuid().optional(),
  status: z.enum(["active", "inactive"]).default("active"),
});
export const departmentSchema = z.object({
  name: z.string().trim().min(2, "Enter a department name").max(60),
});
export const reportSchema = z
  .object({ from: z.iso.date("Choose a start date"), to: z.iso.date("Choose an end date") })
  .refine((r) => r.from <= r.to, { path: ["to"], message: "The end date is before the start" })
  .refine((r) => Date.parse(r.to) - Date.parse(r.from) <= 366 * 24 * 60 * 60 * 1000, {
    path: ["to"],
    message: "Choose a year or less",
  });

export type WorkerInput = z.input<typeof workerFields>;

// Responses. Moments are ISO strings.

export type ExcuseStatus = "pending" | "approved" | "declined";

export type MyRecord = {
  /** Services in the period for "3m"; Sundays out of the whole year for "year". */
  attended: number;
  outOf: number;
  late: number;
  excused: number;
  /** Null until they've attended something. */
  onTimePercent: number | null;
  month: { name: string; attended: number; outOf: number };
  /** Newest first. */
  services: {
    id: string;
    name: string;
    startsAt: string;
    outcome: Outcome;
    checkedInAt: string | null;
    method: "qr" | "usher" | null;
    reason: string | null;
  }[];
};

export type UpcomingService = Service & {
  excuse: { reason: string; status: ExcuseStatus } | null;
};

export type ExcuseRow = {
  id: string;
  reason: string;
  status: ExcuseStatus;
  sentAt: string;
  service: { name: string; startsAt: string };
  worker: { id: string; fullName: string; department: string | null };
  /** Their own excuse, which someone else has to decide. */
  mine: boolean;
};

export type Totals = {
  expected: number;
  onTime: number;
  late: number;
  /** Includes the excused. */
  absent: number;
  excused: number;
  waiting: number;
  usherAssisted: number;
  present: number;
  percent: number | null;
};

export type Overview = {
  /** Null when there has been no service yet. */
  service: Service | null;
  /** Services to choose from, newest first. */
  services: { id: string; name: string; startsAt: string }[];
  totals: Totals;
  /** Percentage points since the service of the same name before this one. */
  change: number | null;
  /** Best attendance first. */
  departments: (Totals & { id: string; name: string; hod: string | null })[];
  /** The same service on its last 8 dates, oldest first, ending with the chosen one. */
  trend: { id: string; startsAt: string; percent: number | null }[];
};

export type DepartmentAttendance = {
  department: DepartmentOption & { hod: string | null };
  service: Service | null;
  totals: Totals;
  workers: {
    id: string;
    fullName: string;
    position: string | null;
    phone: string;
    outcome: Outcome;
    checkedInAt: string | null;
    reason: string | null;
    missedInARow: number;
  }[];
};

export type FollowUp = {
  id: string;
  fullName: string;
  department: string | null;
  phone: string;
  whatsapp: string;
  missed: number;
  lastSeen: string | null;
  /** Someone has been in touch since this run of absences began. */
  contacted: { at: string; by: string; note: string | null } | null;
};

export type WorkerRow = {
  id: string;
  fullName: string;
  workerCode: string | null;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  position: string | null;
  role: Role;
  status: UserStatus;
  department: DepartmentOption | null;
};

export type DepartmentRow = DepartmentOption & {
  hod: { id: string; fullName: string } | null;
  workers: number;
};
