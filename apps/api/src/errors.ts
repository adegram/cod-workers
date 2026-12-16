import { DrizzleQueryError } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/** An expected failure. The message is shown to the user. */
export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, "not_found", `${what} not found`);
export const forbidden = () => new AppError(403, "forbidden", "You don't have access to this");

const pgCodes = { unique: "23505", foreign_key: "23503" };

/** The name of the constraint a failed query broke, or null if it failed for another reason. */
export function violates(error: unknown, kind: keyof typeof pgCodes): string | null {
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  if (cause && typeof cause === "object" && "code" in cause && cause.code === pgCodes[kind]) {
    return "constraint" in cause ? String(cause.constraint) : "unknown";
  }
  return null;
}
