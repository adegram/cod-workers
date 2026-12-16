import { zValidator } from "@hono/zod-validator";
import type { ZodType } from "zod";
import { AppError } from "./errors.ts";

/** Zod validation that replies with the first problem in our error format. */
export const validate = <T extends ZodType, Target extends "json" | "param" | "query">(
  target: Target,
  schema: T,
) =>
  zValidator(target, schema, (result) => {
    if (!result.success) {
      throw new AppError(
        400,
        "invalid_input",
        result.error.issues[0]?.message ?? "Check the form and try again",
      );
    }
  });
