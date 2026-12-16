export const roles = ["worker", "usher", "admin", "head_pastor"] as const;
export type Role = (typeof roles)[number];

export const userStatuses = ["pending", "active", "declined", "inactive"] as const;
export type UserStatus = (typeof userStatuses)[number];

/** Admins and the head pastor see every department. */
export const isAdmin = (role: Role) => role === "admin" || role === "head_pastor";

/** Ushers and admins sign others in and run the entrance screen. */
export const worksTheDoor = (role: Role) => role === "usher" || isAdmin(role);

/**
 * Who may change `from` to `to`. Only the head pastor touches admin access,
 * and nobody can create or demote a head pastor through the app.
 */
export function canChangeRole(actor: Role, from: Role, to: Role): boolean {
  if (from === "head_pastor" || to === "head_pastor") return false;
  if (actor === "head_pastor") return true;
  return actor === "admin" && from !== "admin" && to !== "admin";
}
