"use client";

import { type ExcuseRow, formatDate } from "@cod/core";
import { api, Avatar, Button, cn, ErrorText } from "@cod/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Empty, PageTitle } from "@/components/page-title";
import { scopeName, Shell } from "@/components/shell";

export default function ExcusesPage() {
  return <Shell>{(me) => <Excuses scope={scopeName(me)} />}</Shell>;
}

function Excuses({ scope }: { scope: string }) {
  const { data, error } = useQuery({
    queryKey: ["excuses"],
    queryFn: () => api<ExcuseRow[]>("/excuses"),
  });
  const waiting = data?.filter((e) => e.status === "pending") ?? [];
  const decided = data?.filter((e) => e.status !== "pending") ?? [];
  return (
    <>
      <PageTitle title="Excuses" note={scope} />
      <ErrorText>{error?.message}</ErrorText>
      {!data && !error && <p className="text-muted">Loading…</p>}
      {data && waiting.length === 0 && <Empty>No excuses are waiting for a decision.</Empty>}
      <List excuses={waiting} />
      {decided.length > 0 && (
        <>
          <h2 className="pt-2 font-semibold">Decided in the last month</h2>
          <List excuses={decided} />
        </>
      )}
    </>
  );
}

const List = ({ excuses }: { excuses: ExcuseRow[] }) => (
  <ul className="space-y-3">
    {excuses.map((excuse) => (
      <ExcuseCard key={excuse.id} excuse={excuse} />
    ))}
  </ul>
);

function ExcuseCard({ excuse }: { excuse: ExcuseRow }) {
  const client = useQueryClient();
  const { worker, service, status } = excuse;
  const decide = useMutation({
    mutationFn: (next: "approved" | "declined") =>
      api(`/excuses/${excuse.id}`, "PATCH", { status: next }),
    // A decision changes who counts as absent everywhere.
    onSuccess: () => client.invalidateQueries(),
  });
  return (
    <li className="space-y-3 rounded-card border border-line bg-card p-4">
      <div className="flex items-center gap-3">
        <Avatar name={worker.fullName} />
        <div className="min-w-0 flex-1 text-sm text-muted">
          <p className="text-base font-semibold text-navy">{worker.fullName}</p>
          <p>
            {[worker.department, service.name, formatDate(service.startsAt)]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {status !== "pending" && (
          <span
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-sm font-semibold",
              status === "approved" ? "bg-ontime-soft text-ontime" : "bg-absent-soft text-absent",
            )}
          >
            {status === "approved" ? "Approved" : "Declined"}
          </span>
        )}
      </div>
      <p className="break-words">{excuse.reason}</p>
      <ErrorText>{decide.error?.message}</ErrorText>
      {excuse.mine ? (
        <p className="text-sm text-muted">Someone else has to decide your own excuse.</p>
      ) : (
        <div className="flex gap-2.5">
          {status !== "approved" && (
            <Button
              size="sm"
              variant={status === "pending" ? "navy" : "plain"}
              disabled={decide.isPending}
              onClick={() => decide.mutate("approved")}
            >
              Approve{status === "declined" && " instead"}
            </Button>
          )}
          {status !== "declined" && (
            <Button
              size="sm"
              variant="plain"
              disabled={decide.isPending}
              onClick={() => decide.mutate("declined")}
            >
              Decline{status === "approved" && " instead"}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
