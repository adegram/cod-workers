"use client";

import { type DepartmentAttendance, formatDate, formatTime, type Outcome } from "@cod/core";
import { api, Avatar, cn, ErrorText, StatusChip } from "@cod/ui";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CallButton } from "@/components/contact";
import { Empty } from "@/components/page-title";
import { Shell } from "@/components/shell";

export default function DepartmentPage() {
  return (
    <Shell under="/">
      {() => (
        <Suspense>
          <Department />
        </Suspense>
      )}
    </Shell>
  );
}

type Worker = DepartmentAttendance["workers"][number];
const missing: Outcome[] = ["absent", "excused", "waiting"];

function Department() {
  const { id } = useParams<{ id: string }>();
  const serviceId = useSearchParams().get("service");
  const [filter, setFilter] = useState("all");
  const { data, error } = useQuery({
    queryKey: ["department", id, serviceId],
    queryFn: () =>
      api<DepartmentAttendance>(
        `/departments/${id}/attendance${serviceId ? `?serviceId=${encodeURIComponent(serviceId)}` : ""}`,
      ),
    refetchInterval: 30_000,
  });
  if (!data) {
    return error ? <ErrorText>{error.message}</ErrorText> : <p className="text-muted">Loading…</p>;
  }
  const { department, service, workers } = data;
  const open = service?.phase === "open";
  const filters = [
    { key: "all", label: "All", has: () => true },
    { key: "on_time", label: "On time", has: (w: Worker) => w.outcome === "on_time" },
    { key: "late", label: "Late", has: (w: Worker) => w.outcome === "late" },
    {
      key: "missing",
      label: open ? "Not yet in" : "Absent",
      has: (w: Worker) => missing.includes(w.outcome),
    },
  ];
  const shown = workers.filter(filters.find((f) => f.key === filter)!.has);

  return (
    <>
      <div className="-mx-5 -mt-5 space-y-4 bg-navy px-5 pt-3 pb-5 text-white lg:mx-0 lg:mt-0 lg:rounded-card">
        <div className="flex items-center gap-1">
          <Link
            href={serviceId ? `/?service=${serviceId}` : "/"}
            aria-label="Back to overview"
            className="-ml-3 flex size-11 shrink-0 items-center justify-center"
          >
            <ChevronLeft aria-hidden />
          </Link>
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-bold">{department.name}</h1>
            <p className="text-sm text-white/70">
              {[
                department.hod ? `${department.hod}, HOD` : "No HOD yet",
                service && `${service.name}, ${formatDate(service.startsAt)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "h-11 rounded-full px-3.5 text-sm font-semibold",
                filter === f.key ? "bg-gold text-navy" : "bg-white/12",
              )}
            >
              {f.label} {workers.filter(f.has).length}
            </button>
          ))}
        </div>
      </div>
      <ErrorText>{error?.message}</ErrorText>
      {!service && <Empty>No service has opened yet.</Empty>}
      {service && shown.length === 0 && <Empty>Nobody to show.</Empty>}
      {shown.some((w) => w.outcome === "absent") && filter !== "missing" && (
        <p className="text-sm text-muted">Absent workers first, so you can follow up</p>
      )}
      <ul className="space-y-2">
        {shown.map((worker) => (
          <li
            key={worker.id}
            className="flex items-center gap-3 rounded-card border border-line bg-card px-3.5 py-3"
          >
            <Avatar name={worker.fullName} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{worker.fullName}</p>
              <p className="text-sm break-words text-muted">
                {[worker.position, detail(worker)].filter(Boolean).join(" · ")}
              </p>
            </div>
            {worker.outcome === "absent" && (
              <CallButton name={worker.fullName} phone={worker.phone} />
            )}
            <StatusChip status={worker.outcome} />
          </li>
        ))}
      </ul>
    </>
  );
}

function detail(worker: Worker) {
  if (worker.checkedInAt) return formatTime(worker.checkedInAt);
  if (worker.outcome === "absent" && worker.missedInARow > 1) {
    return `missed ${worker.missedInARow} Sundays`;
  }
  if (worker.reason) {
    return worker.outcome === "excused" ? worker.reason : `excuse not approved: ${worker.reason}`;
  }
  return worker.outcome === "absent" ? "no excuse sent" : "";
}
