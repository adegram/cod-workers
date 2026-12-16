"use client";

import {
  type CheckInResult,
  formatTime,
  type Service,
  type WorkerMatch,
  worksTheDoor,
} from "@cod/core";
import { api, Avatar, Button, cn, ErrorText, Input, todayQuery, useMe } from "@cod/ui";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";

export default function UsherPage() {
  const { me } = useMe();
  const today = useQuery(todayQuery);
  const open = today.data?.filter((s) => s.phase === "open") ?? [];
  const [serviceId, setServiceId] = useState<string>();
  const service = open.find((s) => s.id === serviceId) ?? open[0];

  const message =
    me && !(me.status === "active" && worksTheDoor(me.role))
      ? "Only ushers and admins can sign other people in."
      : today.error
        ? today.error.message
        : today.data && !service
          ? "Sign-in isn't open for any service right now."
          : undefined;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-navy px-5 pt-4 pb-4 text-white">
        <div className="mx-auto flex max-w-md items-center gap-2">
          <Link href="/" aria-label="Back" className="flex size-11 items-center justify-center">
            <ChevronLeft aria-hidden />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-xl font-bold">Sign in a worker</h1>
            <p className="text-sm text-white/70">
              Usher desk{open.length === 1 && service && ` · ${service.name}`}
            </p>
          </div>
        </div>
        {open.length > 1 && service && (
          <select
            aria-label="Service"
            className="mx-auto mt-3 block h-11 w-full max-w-md rounded-button bg-white/10 px-4"
            value={service.id}
            onChange={(e) => setServiceId(e.target.value)}
          >
            {open.map((s) => (
              <option key={s.id} value={s.id} className="text-navy">
                {s.name}
              </option>
            ))}
          </select>
        )}
      </header>
      {message ? (
        <p className="mx-auto w-full max-w-md p-5 text-muted">{message}</p>
      ) : (
        me && service && <Desk key={service.id} service={service} />
      )}
    </div>
  );
}

function Desk({ service }: { service: Service }) {
  const client = useQueryClient();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<WorkerMatch | null>(null);
  const q = useDeferredValue(query.trim());

  const matches = useQuery({
    queryKey: ["worker-search", service.id, q],
    queryFn: () =>
      api<WorkerMatch[]>(`/workers/search?${new URLSearchParams({ q, serviceId: service.id })}`),
    enabled: q.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const signIn = useMutation({
    mutationFn: (worker: WorkerMatch) =>
      api<CheckInResult>("/checkins/manual", "POST", { userId: worker.id, serviceId: service.id }),
    onSuccess: () => {
      setPicked(null);
      setQuery("");
      void client.invalidateQueries({ queryKey: ["worker-search"] });
      void client.invalidateQueries({ queryKey: todayQuery.queryKey });
    },
  });
  const done = signIn.data;
  const found = q.length >= 2 ? matches.data : undefined;

  return (
    <>
      <div className="bg-navy px-5 pb-4">
        <div className="mx-auto max-w-md">
          <label htmlFor="worker" className="mb-2 block text-sm text-white/80">
            Worker ID or full name
          </label>
          <Input
            id="worker"
            type="search"
            autoComplete="off"
            autoCapitalize="none"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPicked(null);
              signIn.reset();
            }}
          />
        </div>
      </div>
      <main className="mx-auto w-full max-w-md flex-1 space-y-3 p-5">
        {done && (
          <p role="status" className="rounded-card bg-ontime-soft p-4 text-ontime">
            <strong>{done.worker.fullName}</strong>{" "}
            {done.already ? "was already signed in at" : "is signed in at"}{" "}
            {formatTime(done.checkedInAt)} · {done.status === "late" ? "Late" : "On time"}
          </p>
        )}
        <ErrorText>{(signIn.error ?? matches.error)?.message}</ErrorText>
        {found && (
          <p className="text-sm text-muted" role="status">
            {found.length === 1 ? "1 match" : `${found.length} matches`}
            {found.length === 20 && " shown. Type more to narrow it down"}
          </p>
        )}
        <ul className="space-y-2">
          {found?.map((worker) => (
            <li key={worker.id}>
              <button
                type="button"
                disabled={!!worker.signedInAt}
                aria-pressed={picked?.id === worker.id}
                onClick={() => setPicked(worker)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-card border bg-card px-3.5 py-3 text-left",
                  picked?.id === worker.id ? "border-navy ring-1 ring-navy" : "border-line",
                )}
              >
                <Avatar name={worker.fullName} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{worker.fullName}</span>
                  <span className="block text-sm text-muted">
                    {[worker.department, worker.workerCode].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 text-sm font-semibold",
                    worker.signedInAt ? "text-ontime" : "text-muted",
                  )}
                >
                  {worker.signedInAt ? `In at ${formatTime(worker.signedInAt)}` : "Not yet"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </main>
      <footer className="sticky bottom-0 border-t border-line bg-card px-5 py-3 pb-6">
        <div className="mx-auto max-w-md">
          <Button
            disabled={!picked || signIn.isPending}
            onClick={() => picked && signIn.mutate(picked)}
          >
            {picked ? `Sign in ${picked.fullName}` : "Pick a worker to sign in"}
          </Button>
        </div>
      </footer>
    </>
  );
}
