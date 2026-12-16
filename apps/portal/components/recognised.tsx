import { type CheckInResult, formatDate, formatTime } from "@cod/core";
import { cn, initials, StatusChip } from "@cod/ui";
import { Check } from "lucide-react";
import Link from "next/link";

export function Recognised({ result }: { result: CheckInResult }) {
  const { worker, service, lastSundays } = result;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-5 pt-14 pb-10">
      <div className="text-center">
        <span className="mx-auto flex size-21 items-center justify-center rounded-full bg-ontime">
          <Check aria-hidden className="size-10 text-white" strokeWidth={3} />
        </span>
        <h1 className="mt-6 font-heading text-[28px] font-bold" role="status">
          {result.already
            ? `You're already signed in at ${formatTime(result.checkedInAt)}`
            : "You're signed in"}
        </h1>
        <p className="mt-1 text-muted">
          {service.name} · {formatDate(service.startsAt)}
        </p>
      </div>

      <section className="mt-3 rounded-[20px] border border-line bg-card">
        <div className="flex items-center gap-4 p-5">
          <span
            aria-hidden
            className="flex size-18 shrink-0 items-center justify-center rounded-full bg-gold-soft font-heading text-2xl font-bold"
          >
            {initials(worker.fullName)}
          </span>
          <div className="space-y-1">
            <p className="text-xl font-semibold">{worker.fullName}</p>
            <p className="text-sm text-muted">
              {[worker.department, worker.position].filter(Boolean).join(" · ")}
            </p>
            <p className="inline-block rounded-md bg-excused-soft px-2.5 py-0.5 text-sm font-semibold tracking-wide">
              {worker.workerCode}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 divide-x divide-line border-t border-line">
          <div className="p-5">
            <dt className="text-xs text-muted">Time signed in</dt>
            <dd className="mt-1 font-heading text-2xl font-bold">
              {formatTime(result.checkedInAt)}
            </dd>
          </div>
          <div className="p-5">
            <dt className="mb-1.5 text-xs text-muted">Status</dt>
            <dd>
              <StatusChip status={result.status} minutesLate={result.minutesLate} />
            </dd>
          </div>
        </dl>
      </section>

      {lastSundays.length > 0 && (
        <section className="flex items-center justify-between rounded-card border border-line bg-card p-4">
          <div>
            <p className="text-xs text-muted">
              {lastSundays.length === 1 ? "Last Sunday" : `Last ${lastSundays.length} Sundays`}
            </p>
            <p className="font-semibold">
              {lastSundays.filter(Boolean).length} of {lastSundays.length} attended
            </p>
          </div>
          <div aria-hidden className="flex gap-1">
            {lastSundays.map((attended, i) => (
              <span
                key={i}
                className={cn("h-6 w-3 rounded", attended ? "bg-ontime" : "bg-excused/20")}
              />
            ))}
          </div>
        </section>
      )}
      <p className="text-sm leading-relaxed text-muted">
        Your name now shows on the entrance screen.
      </p>
      <Link
        href="/"
        className="mt-auto flex h-[52px] items-center justify-center rounded-button bg-navy font-semibold text-white"
      >
        Done
      </Link>
    </main>
  );
}
