import { roles, userStatuses } from "@cod/core";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgSequence,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", roles);
export const userStatusEnum = pgEnum("user_status", userStatuses);
export const attendanceStatusEnum = pgEnum("attendance_status", ["on_time", "late"]);
export const attendanceMethodEnum = pgEnum("attendance_method", ["qr", "usher"]);
export const excuseStatusEnum = pgEnum("excuse_status", ["pending", "approved", "declined"]);

/** Hands out Worker ID numbers on approval. */
export const workerCodeSeq = pgSequence("worker_code_seq");

const id = () => uuid("id").primaryKey().defaultRandom();
const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () =>
  ts("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const departments = pgTable("departments", {
  id: id(),
  name: text("name").notNull().unique(),
  /** Set only by the head pastor. */
  hodUserId: uuid("hod_user_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

/** Property names follow Better Auth (name, phoneNumber, email); columns follow our docs. */
export const users = pgTable(
  "users",
  {
    id: id(),
    workerCode: text("worker_code").unique(),
    name: text("full_name").notNull(),
    phoneNumber: text("phone").notNull().unique(),
    phoneNumberVerified: boolean("phone_verified").notNull().default(false),
    whatsapp: text("whatsapp"),
    email: text("email").unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    /** Better Auth requires this column. We don't keep photos, so it must stay empty. */
    image: text("image"),
    departmentId: uuid("department_id").references(() => departments.id),
    /** What they typed under "Others", until an admin assigns a department. */
    otherDepartment: text("other_department"),
    position: text("position"),
    role: roleEnum("role").notNull().default("worker"),
    status: userStatusEnum("status").notNull().default("pending"),
    consentedAt: ts("consented_at"),
    approvedBy: uuid("approved_by").references((): AnyPgColumn => users.id),
    approvedAt: ts("approved_at"),
    deactivatedAt: ts("deactivated_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("users_department_status").on(t.departmentId, t.status),
    uniqueIndex("users_one_head_pastor")
      .on(t.role)
      .where(sql`${t.role} = 'head_pastor'`),
    check("users_active_has_code", sql`${t.status} <> 'active' or ${t.workerCode} is not null`),
    check("users_no_photos", sql`${t.image} is null`),
    check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
  ],
);

// Better Auth

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: ts("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique().on(t.providerId, t.accountId), index("accounts_user").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier").on(t.identifier)],
);

/** SMS codes (hashed). Rows double as the log that rate limits count. */
export const otpCodes = pgTable(
  "otp_codes",
  {
    id: id(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    ip: text("ip"),
    expiresAt: ts("expires_at").notNull(),
    consumedAt: ts("consumed_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("otp_codes_phone_created").on(t.phone, t.createdAt),
    index("otp_codes_created").on(t.createdAt),
  ],
);

// Attendance

export const services = pgTable(
  "services",
  {
    id: id(),
    name: text("name").notNull(),
    /** Sign-in is open from opensAt until closesAt, by the server's clock. */
    opensAt: ts("opens_at").notNull(),
    startsAt: ts("starts_at").notNull(),
    lateAfter: ts("late_after").notNull(),
    closesAt: ts("closes_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("services_starts_at").on(t.startsAt),
    check("services_opens_before_closes", sql`${t.opensAt} < ${t.closesAt}`),
  ],
);

export const attendance = pgTable(
  "attendance",
  {
    id: id(),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    /** Their department at the time, so history survives a move. */
    departmentId: uuid("department_id").references(() => departments.id),
    checkedInAt: ts("checked_in_at").notNull().defaultNow(),
    status: attendanceStatusEnum("status").notNull(),
    method: attendanceMethodEnum("method").notNull(),
    recordedBy: uuid("recorded_by").references(() => users.id),
  },
  (t) => [
    unique().on(t.serviceId, t.userId),
    index("attendance_service").on(t.serviceId),
    index("attendance_user").on(t.userId),
    check("attendance_usher_recorded", sql`${t.method} <> 'usher' or ${t.recordedBy} is not null`),
  ],
);

export const excuses = pgTable(
  "excuses",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id),
    reason: text("reason").notNull(),
    status: excuseStatusEnum("status").notNull().default("pending"),
    decidedBy: uuid("decided_by").references(() => users.id),
    decidedAt: ts("decided_at"),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.serviceId, t.userId)],
);

export const followUps = pgTable(
  "follow_ups",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    contactedBy: uuid("contacted_by")
      .notNull()
      .references(() => users.id),
    contactedAt: ts("contacted_at").notNull().defaultNow(),
    note: text("note"),
  },
  (t) => [index("follow_ups_user").on(t.userId)],
);
