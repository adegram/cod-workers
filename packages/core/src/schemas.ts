import { z } from "zod";
import { normalizePhone } from "./phone.ts";
import type { Role, UserStatus } from "./roles.ts";

export const phoneSchema = z.string().transform((value, ctx) => {
  const phone = normalizePhone(value);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Enter a valid Nigerian mobile number" });
    return z.NEVER;
  }
  return phone;
});

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const otpCodeSchema = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");
export const otpRequestSchema = z.object({ phone: phoneSchema });
export const otpVerifySchema = z.object({ phone: phoneSchema, code: otpCodeSchema });

const person = {
  fullName: z
    .string()
    .trim()
    .min(3, "Enter the full name")
    .max(100)
    .regex(/\S\s+\S/, "Enter a first name and surname"),
  phone: phoneSchema,
  position: z.preprocess(blankToUndefined, z.string().trim().max(60).optional()),
  whatsapp: z.preprocess(blankToUndefined, phoneSchema.optional()),
};
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));

const signUpFields = z.object({
  ...person,
  email,
  /** Null means "Others": otherDepartment holds what they typed. */
  departmentId: z.uuid("Choose your department").nullable(),
  otherDepartment: z.preprocess(blankToUndefined, z.string().trim().max(60).optional()),
  consent: z.literal(true, "Please agree before you continue"),
});

/** A worker's record as admins edit it. Not everyone has an email address. */
export const workerFields = z.object({
  ...person,
  email: z.preprocess(blankToUndefined, email.optional()),
  departmentId: z.uuid("Choose a department"),
});

const needsOther = (v: { departmentId: string | null; otherDepartment?: string | undefined }) =>
  v.departmentId !== null || !!v.otherDepartment;
const otherIssue = { path: ["otherDepartment"], message: "Type your department" };

export const signUpSchema = signUpFields.refine(needsOther, otherIssue);
export const signUpVerifySchema = signUpFields
  .extend({ code: otpCodeSchema })
  .refine(needsOther, otherIssue);

export const approveSchema = z.object({ departmentId: z.uuid().optional() });
export const setHodSchema = z.object({ userId: z.uuid().nullable() });
export const setRoleSchema = z.object({ role: z.enum(["worker", "usher", "admin"]) });
export const idParamSchema = z.object({ id: z.uuid() });

export type SignUpInput = z.output<typeof signUpSchema>;

// Responses

/** Public settings every web app needs before sign-in. */
export type SiteConfig = {
  google: boolean;
  /** Whether signing in by QR needs the phone's location. */
  geofence: boolean;
  /** Whether the head pastor can appoint HODs and give admin access. */
  leaderRoles: boolean;
  portalUrl: string;
  backofficeUrl: string;
};

export type DepartmentOption = { id: string; name: string };

export type Me = {
  id: string;
  fullName: string;
  workerCode: string | null;
  phone: string;
  email: string | null;
  position: string | null;
  role: Role;
  status: UserStatus;
  department: DepartmentOption | null;
  otherDepartment: string | null;
  /** Departments this person heads. */
  hodOf: DepartmentOption[];
};

export type PendingWorker = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  position: string | null;
  department: DepartmentOption | null;
  otherDepartment: string | null;
  createdAt: string;
};

export type ApiError = { error: { code: string; message: string } };
