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

/**
 * Who may edit or deactivate a worker. Whoever can change a phone number can take over
 * the account, so admins can't touch each other's records or the head pastor's.
 */
export function canEditWorker(
  actor: { id: string; role: Role },
  target: { id: string; role: Role },
): boolean {
  if (!isAdmin(actor.role)) return false;
  if (actor.id === target.id) return true;
  if (target.role === "head_pastor") return false;
  return target.role !== "admin" || actor.role === "head_pastor";
}
