"use client";

import { formatDate, formatTime } from "@cod/core";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Calendar } from "lucide-react";
import Link from "next/link";
import { recordQuery, upcomingQuery } from "@/lib/queries";

/** This month, punctuality, the next service and the excuse link. */
export function MyCards() {
  const record = useQuery(recordQuery("3m")).data;
  const next = useQuery(upcomingQuery).data?.[0];
  return (
    <>
      {record && (
        <Link href="/record" className="grid grid-cols-2 gap-3">
          <span className="sr-only">My record</span>
          <div className="rounded-card border border-line bg-card p-4">
            <p className="text-sm text-muted">{record.month.name}</p>
            <p className="font-heading text-2xl font-bold">
              {record.month.attended} of {record.month.outOf}
            </p>
            <p className="text-sm text-muted">services attended</p>
          </div>
          <div className="rounded-card border border-line bg-card p-4">
            <p className="text-sm text-muted">On time</p>
            <p className="font-heading text-2xl font-bold text-ontime">
              {record.onTimePercent === null ? "–" : `${record.onTimePercent}%`}
            </p>
            <p className="text-sm text-muted">last 3 months</p>
          </div>
        </Link>
      )}
      {next && (
        <div className="flex items-center gap-3.5 rounded-card border border-line bg-card p-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-excused-soft">
            <Calendar aria-hidden className="size-5" />
          </span>
          <div>
            <p className="text-sm text-muted">Next service</p>
            <p className="font-semibold">
              {formatDate(next.startsAt)} · {next.name}
            </p>
            <p className="text-sm text-muted">Sign in by {formatTime(next.lateAfter)}</p>
          </div>
        </div>
      )}
      <Link
        href="/excuse"
        className="flex min-h-16 items-center justify-between gap-3 rounded-card border border-line bg-card p-4"
      >
        <span>
          <span className="block font-semibold">Can&apos;t make a service?</span>
          <span className="text-sm text-muted">Tell your HOD ahead of time</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold">
          Send excuse <ArrowRight aria-hidden className="size-4" />
        </span>
      </Link>
    </>
  );
}
