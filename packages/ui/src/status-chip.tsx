import type { SignedIn } from "@cod/core";
import { cn } from "./utils";

export function StatusChip({
  status,
  minutesLate,
}: Pick<SignedIn, "status"> & { minutesLate?: number | null }) {
  return (
    <span
      className={cn(
        "inline-block shrink-0 rounded-full px-3 py-1 text-sm font-semibold",
        status === "late" ? "bg-late-soft text-late" : "bg-ontime-soft text-ontime",
      )}
    >
      {status === "late" ? "Late" : "On time"}
      {status === "late" && minutesLate ? ` · ${minutesLate} min` : ""}
    </span>
  );
}
