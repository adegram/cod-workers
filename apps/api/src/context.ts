import type { Role, UserStatus } from "@cod/core";
import type { Db } from "@cod/db";
import type { Auth } from "./auth.ts";
import type { Env } from "./env.ts";
import type { Otp } from "./otp.ts";
import type { Site } from "./sites.ts";
import type { SendSms } from "./sms.ts";

export type Deps = {
  env: Env;
  db: Db;
  /** For sessions, which both web apps share. */
  auth: Auth;
  portal: Site;
  backoffice: Site;
  otp: Otp;
  sendSms: SendSms;
  /** The server's clock. Tests replace it. */
  now: () => Date;
};

/** The signed-in person, read from the database on every request. */
export type CurrentUser = {
  id: string;
  role: Role;
  status: UserStatus;
  /** Departments they head. */
  hodOf: { id: string; name: string }[];
};

export type AppContext = { Variables: { user: CurrentUser } };
