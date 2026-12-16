import type { Outcome } from "@cod/core";
import { cn } from "./utils";

const looks: Record<Outcome, { label: string; className: string }> = {
  on_time: { label: "On time", className: "bg-ontime-soft text-ontime" },
  late: { label: "Late", className: "bg-late-soft text-late" },
  absent: { label: "Absent", className: "bg-absent-soft text-absent" },
  excused: { label: "Excused", className: "bg-excused-soft text-excused" },
  waiting: { label: "Not yet in", className: "bg-page text-muted" },
};

export function StatusChip({
  status,
  minutesLate,
}: {
  status: Outcome;
  minutesLate?: number | null;
}) {
  const { label, className } = looks[status];
  return (
    <span
      className={cn(
        "inline-block shrink-0 rounded-full px-3 py-1 text-sm font-semibold",
        className,
      )}
    >
      {label}
      {status === "late" && minutesLate ? ` · ${minutesLate} min` : ""}
    </span>
  );
}
