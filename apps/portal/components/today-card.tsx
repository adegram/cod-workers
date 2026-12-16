import { formatDate, formatTime, type TodayService } from "@cod/core";
import { ScanLine } from "lucide-react";
import Link from "next/link";

export function TodayCard({ service }: { service: TodayService }) {
  const { mine, phase } = service;
  const status = mine
    ? mine.status === "late"
      ? "Signed in · late"
      : "Signed in"
    : phase === "closed"
      ? "Missed"
      : "Not signed in";
  return (
    <section className="rounded-[20px] bg-navy p-5 text-white">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-white/75">Today · {formatDate(service.startsAt)}</p>
        <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">{status}</span>
      </div>
      <h2 className="font-heading text-xl font-bold">{service.name}</h2>
      <p className="mt-1 text-sm text-white/80">
        Starts {formatTime(service.startsAt)} ·{" "}
        {mine
          ? `you signed in at ${formatTime(mine.checkedInAt)}`
          : phase === "upcoming"
            ? `sign-in opens at ${formatTime(service.opensAt)}`
            : phase === "closed"
              ? "sign-in has closed"
              : `sign in by ${formatTime(service.lateAfter)}`}
      </p>
      {phase === "open" && !mine && (
        <Link
          href="/scan"
          className="mt-4 flex h-[54px] items-center justify-center gap-3 rounded-button bg-gold font-semibold text-navy"
        >
          <ScanLine aria-hidden className="size-5" />
          Scan to sign in
        </Link>
      )}
    </section>
  );
}
