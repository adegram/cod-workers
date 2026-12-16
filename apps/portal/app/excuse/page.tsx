"use client";

import { formatDate, formatTime, sendExcuseSchema, type UpcomingService } from "@cod/core";
import { api, Button, ErrorText, Field, useMe } from "@cod/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BackBar } from "@/components/back-bar";
import { upcomingQuery } from "@/lib/queries";

export default function ExcusePage() {
  useMe(); // Sends anyone signed out to sign in.
  const { data, error } = useQuery(upcomingQuery);
  const [openId, setOpenId] = useState<string>();
  return (
    <>
      <BackBar title="Send an excuse" />
      <main className="mx-auto max-w-2xl space-y-4 p-5">
        <p className="leading-relaxed text-muted">
          Choose the service you can&apos;t make. Your HOD or an admin will see your reason.
        </p>
        <ErrorText>{error?.message}</ErrorText>
        {!data && !error && <p className="text-muted">Loading…</p>}
        {data?.length === 0 && (
          <p className="rounded-card border border-line bg-card p-5 text-muted">
            No services are planned yet.
          </p>
        )}
        <ul className="space-y-3">
          {data?.map((service) => (
            <ServiceItem
              key={service.id}
              service={service}
              open={openId === service.id}
              onOpen={() => setOpenId(service.id)}
              onClose={() => setOpenId(undefined)}
            />
          ))}
        </ul>
      </main>
    </>
  );
}

const statuses = {
  pending: "Waiting for a decision",
  approved: "Approved",
  declined: "Declined. Please speak to your HOD",
};

function ServiceItem(props: {
  service: UpcomingService;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { service, open, onOpen, onClose } = props;
  const { excuse } = service;
  const client = useQueryClient();
  const [reason, setReason] = useState(excuse?.reason ?? "");
  const [problem, setProblem] = useState<string>();
  const send = useMutation({
    mutationFn: () => api("/excuses", "POST", { serviceId: service.id, reason }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: upcomingQuery.queryKey });
      onClose();
    },
  });
  const field = `reason-${service.id}`;
  return (
    <li className="space-y-3 rounded-card border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{service.name}</p>
          <p className="text-sm text-muted">
            {formatDate(service.startsAt)} · starts {formatTime(service.startsAt)}
          </p>
        </div>
        {!open && (!excuse || excuse.status === "pending") && (
          <Button size="sm" variant="plain" className="shrink-0" onClick={onOpen}>
            {excuse ? "Change" : "Can't make it"}
          </Button>
        )}
      </div>
      {excuse && !open && (
        <div className="rounded-xl bg-excused-soft px-4 py-3 text-sm text-excused">
          <p className="font-semibold">{statuses[excuse.status]}</p>
          <p className="break-words">{excuse.reason}</p>
        </div>
      )}
      {open && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const result = sendExcuseSchema.safeParse({ serviceId: service.id, reason });
            setProblem(result.error?.issues[0]?.message);
            if (result.success) send.mutate();
          }}
        >
          <Field label="Reason" htmlFor={field} hint="for example, travelling">
            <textarea
              id={field}
              rows={3}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-button border border-line bg-card px-4 py-3 text-base"
            />
          </Field>
          <ErrorText>{problem ?? send.error?.message}</ErrorText>
          <div className="flex gap-2.5">
            <Button type="submit" disabled={send.isPending}>
              Send
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
