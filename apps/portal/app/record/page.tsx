"use client";

import { formatDay, formatTime, type MyRecord } from "@cod/core";
import { cn, ErrorText, StatusChip, useMe } from "@cod/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { BackBar } from "@/components/back-bar";
import { recordQuery } from "@/lib/queries";

const periods = [
  { id: "3m", label: "3 months" },
  { id: "year", label: "This year" },
] as const;

export default function RecordPage() {
  useMe(); // Sends anyone signed out to sign in.
  const [period, setPeriod] = useState<"3m" | "year">("3m");
  const { data, error } = useQuery({
    ...recordQuery(period),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <BackBar title="My record" />
      <main className="mx-auto max-w-2xl space-y-4 p-5">
        <div className="flex gap-2">
          {periods.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={period === id}
              onClick={() => setPeriod(id)}
              className={cn(
                "h-11 rounded-full border px-4 text-sm",
                period === id
                  ? "border-navy bg-navy font-semibold text-white"
                  : "border-line bg-card",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <ErrorText>{error?.message}</ErrorText>
        {!data && !error && <p className="text-muted">Loading…</p>}
        {data && <Record data={data} unit={period === "year" ? "Sundays" : "Attended"} />}
        <Link
          href="/excuse"
          className="flex h-[52px] items-center justify-center rounded-button border-[1.5px] border-navy font-semibold"
        >
          Send an excuse for a coming service
        </Link>
      </main>
    </>
  );
}

function Record({ data, unit }: { data: MyRecord; unit: string }) {
  return (
    <>
      <dl className="grid grid-cols-3 divide-x divide-line rounded-card border border-line bg-card">
        <Count label={unit} value={`${data.attended} / ${data.outOf}`} />
        <Count label="Late" value={data.late} className="text-late" />
        <Count label="Excused" value={data.excused} />
      </dl>
      <section className="rounded-card border border-line bg-card">
        <h2 className="border-b border-line px-4 py-3 font-semibold">Recent services</h2>
        {data.services.length === 0 && (
          <p className="p-4 text-muted">Services you attend will show here.</p>
        )}
        <ul className="divide-y divide-line">
          {data.services.map((service) => {
            const [day, month] = formatDay(service.startsAt).split(" ");
            return (
              <li key={service.id} className="flex items-center gap-4 px-4 py-3">
                <div className="w-11 shrink-0 text-center">
                  <p className="text-xs font-semibold text-muted uppercase">{month}</p>
                  <p className="font-heading text-xl leading-tight font-bold">{day}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{service.name}</p>
                  <p className="text-sm break-words text-muted">
                    {service.checkedInAt
                      ? `Signed in ${formatTime(service.checkedInAt)} · ${service.method === "usher" ? "usher" : "QR"}`
                      : (service.reason ?? "No excuse sent")}
                  </p>
                </div>
                <StatusChip status={service.outcome} />
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

const Count = (props: { label: string; value: string | number; className?: string }) => (
  <div className="p-4">
    <dt className="text-xs text-muted">{props.label}</dt>
    <dd className={cn("mt-0.5 font-heading text-xl font-bold", props.className)}>{props.value}</dd>
  </div>
);
