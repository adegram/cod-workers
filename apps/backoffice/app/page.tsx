"use client";

import { formatDate, formatDay, formatTime, isAdmin, type Me, type Overview } from "@cod/core";
import { api, cn, ErrorText, Select, useMe } from "@cod/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, Suspense, useEffect } from "react";
import { FollowUpList, followUpsQuery } from "@/components/follow-up-list";
import { Empty, PageTitle } from "@/components/page-title";
import { pagesFor, scopeName, Shell } from "@/components/shell";

export default function OverviewPage() {
  const router = useRouter();
  const { me } = useMe();
  // Ushers who aren't leaders only come here for the entrance screen.
  const first = me && pagesFor(me)[0]?.href;
  const elsewhere = first && first !== "/" ? first : undefined;
  useEffect(() => {
    if (elsewhere) router.replace(elsewhere);
  }, [elsewhere, router]);
  if (elsewhere) return null;
  return (
    <Shell wide>
      {(me) => (
        <Suspense>
          <Dashboard me={me} />
        </Suspense>
      )}
    </Shell>
  );
}

function Dashboard({ me }: { me: Me }) {
  const router = useRouter();
  const chosen = useSearchParams().get("service");
  const { data, error } = useQuery({
    queryKey: ["overview", chosen],
    queryFn: () =>
      api<Overview>(
        `/dashboard/overview${chosen ? `?serviceId=${encodeURIComponent(chosen)}` : ""}`,
      ),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
  const followUps = useQuery(followUpsQuery);
  const service = data?.service;

  return (
    <>
      <PageTitle title="Overview" note={`${me.fullName} · ${scopeName(me)}`}>
        {service && (
          <div className="w-full sm:w-80">
            <Select
              aria-label="Service"
              value={service.id}
              onChange={(e) => router.replace(`/?service=${e.target.value}`, { scroll: false })}
            >
              {data.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {formatDate(s.startsAt)}
                </option>
              ))}
              {!data.services.some((s) => s.id === service.id) && (
                <option value={service.id}>
                  {service.name} · {formatDate(service.startsAt)}
                </option>
              )}
            </Select>
          </div>
        )}
      </PageTitle>
      <ErrorText>{error?.message}</ErrorText>
      {!data && !error && <p className="text-muted">Loading…</p>}
      {data && !service && (
        <Empty>
          No service has opened yet.
          {isAdmin(me.role) && " Add one on the Services page."}
        </Empty>
      )}
      {data && service && (
        <>
          <Totals data={data} open={service.phase === "open"} lateAfter={service.lateAfter} />
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Departments data={data} serviceId={service.id} />
            <Card title="Needs follow-up" note="Absent 3 Sundays or more in a row">
              {followUps.error && <p className="p-4 text-absent">{followUps.error.message}</p>}
              {followUps.data?.length === 0 && (
                <p className="p-4 text-muted">Nobody needs follow-up.</p>
              )}
              {followUps.data && <FollowUpList people={followUps.data.slice(0, 4)} />}
              {(followUps.data?.length ?? 0) > 4 && (
                <Link
                  href="/follow-ups"
                  className="flex min-h-12 items-center justify-center border-t border-line text-sm font-semibold"
                >
                  See all {followUps.data!.length}
                </Link>
              )}
            </Card>
          </div>
          <Trend data={data} name={service.name} />
        </>
      )}
    </>
  );
}

const Card = (props: { title: string; note?: string; children: ReactNode }) => (
  <section className="rounded-card border border-line bg-card">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line px-4 py-3">
      <h2 className="font-semibold">{props.title}</h2>
      {props.note && <p className="text-sm text-muted">{props.note}</p>}
    </div>
    {props.children}
  </section>
);

function Totals({ data, open, lateAfter }: { data: Overview; open: boolean; lateAfter: string }) {
  const { totals, change } = data;
  const direction =
    change === null || open
      ? ""
      : change === 0
        ? " · same as last time"
        : ` · ${change > 0 ? "up" : "down"} ${Math.abs(change)} pts`;
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Total
        dark
        label="Present"
        value={totals.present}
        of={totals.expected}
        note={`${totals.percent ?? 0}%${direction}`}
      />
      {open ? (
        <Total label="Not yet in" value={totals.waiting} note={`${totals.excused} excused`} />
      ) : (
        <Total
          label="Absent"
          value={totals.absent}
          note={`${totals.excused} excused`}
          className="text-absent"
        />
      )}
      <Total
        label="Late"
        value={totals.late}
        note={`after ${formatTime(lateAfter)}`}
        className="text-late"
      />
      <Total label="Usher-assisted" value={totals.usherAssisted} note="by ID or name" />
    </dl>
  );
}

const Total = (props: {
  label: string;
  value: number;
  of?: number;
  note: string;
  dark?: boolean;
  className?: string;
}) => (
  <div
    className={cn(
      "rounded-card border p-4",
      props.dark ? "border-navy bg-navy text-white" : "border-line bg-card",
    )}
  >
    <dt className={cn("text-sm", props.dark ? "text-white/75" : "text-muted")}>{props.label}</dt>
    <dd>
      <span className={cn("font-heading text-3xl font-bold", props.className)}>{props.value}</span>
      {props.of !== undefined && <span className="text-white/70"> / {props.of}</span>}
      <span className={cn("block text-sm", props.dark ? "text-white/85" : "text-muted")}>
        {props.note}
      </span>
    </dd>
  </div>
);

const Departments = ({ data, serviceId }: { data: Overview; serviceId: string }) => (
  <Card title="Departments" note="Tap to see workers">
    <ul className="divide-y divide-line">
      {data.departments.map((d) => (
        <li key={d.id}>
          <Link
            href={`/attendance/${d.id}?service=${serviceId}`}
            className="flex items-center gap-4 px-4 py-3.5"
          >
            <span className="min-w-0 flex-1">
              <span className="flex justify-between gap-3">
                <span className="min-w-0 truncate">
                  <span className="font-semibold">{d.name}</span>
                  {d.hod && <span className="hidden text-sm text-muted sm:inline"> · {d.hod}</span>}
                </span>
                <span className="shrink-0 text-sm">
                  {d.present} / {d.expected}
                </span>
              </span>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-excused-soft">
                <span
                  className={cn(
                    "block h-full rounded-full",
                    (d.percent ?? 0) < 87 ? "bg-gold" : "bg-navy",
                  )}
                  style={{ width: `${d.percent ?? 0}%` }}
                />
              </span>
            </span>
            <span className="w-11 shrink-0 text-right text-sm font-semibold">
              {d.percent === null ? "–" : `${d.percent}%`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  </Card>
);

const Trend = ({ data, name }: { data: Overview; name: string }) => (
  <Card
    title={`Attendance, last ${data.trend.length} services`}
    note={`${name} · % of workers present`}
  >
    <ol className="flex justify-around gap-2 px-3 pt-5 pb-4">
      {data.trend.map((point, i) => (
        <li key={point.id} className="flex min-w-0 flex-1 flex-col items-center text-center">
          <span className="flex h-40 w-full flex-col items-center justify-end">
            <span className="mb-1 text-xs font-semibold">
              {point.percent === null ? "–" : `${point.percent}%`}
            </span>
            <span
              aria-hidden
              className={cn(
                "w-full max-w-14 rounded-t-md",
                i === data.trend.length - 1 ? "bg-gold" : "bg-navy",
              )}
              style={{ height: `${(point.percent ?? 0) * 0.85}%` }}
            />
          </span>
          <span className="mt-1.5 text-xs text-muted">{formatDay(point.startsAt)}</span>
        </li>
      ))}
    </ol>
  </Card>
);
