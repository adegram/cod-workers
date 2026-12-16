"use client";

import { formatDate, formatTime, type Service } from "@cod/core";
import { api, Button, cn, ErrorText } from "@cod/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { ServiceForm } from "./service-form";

export default function ServicesPage() {
  return <Shell>{() => <Services />}</Shell>;
}

const phases = {
  upcoming: { label: "Upcoming", className: "bg-excused-soft text-excused" },
  open: { label: "Sign-in open", className: "bg-ontime-soft text-ontime" },
  closed: { label: "Closed", className: "bg-page text-muted" },
};

function Services() {
  /** The service being edited, "new", or nothing. */
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const services = useQuery({
    queryKey: ["services"],
    queryFn: () => api<Service[]>("/services"),
    refetchInterval: 60_000,
  });
  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="font-heading text-2xl font-bold">Services</h1>
        {!editing && (
          <Button size="sm" onClick={() => setEditing("new")}>
            New service
          </Button>
        )}
      </div>
      {editing === "new" && <ServiceForm onDone={() => setEditing(null)} />}
      <ErrorText>{services.error?.message}</ErrorText>
      {services.isPending && <p className="text-muted">Loading…</p>}
      {services.data?.length === 0 && (
        <p className="rounded-card border border-line bg-card p-5 text-muted">
          No services yet. Create the first one so workers can sign in.
        </p>
      )}
      <ul className="space-y-3">
        {services.data?.map((service) =>
          editing !== "new" && editing?.id === service.id ? (
            <li key={service.id}>
              <ServiceForm service={service} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <ServiceRow key={service.id} service={service} onEdit={() => setEditing(service)} />
          ),
        )}
      </ul>
    </>
  );
}

function ServiceRow({ service, onEdit }: { service: Service; onEdit: () => void }) {
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => api(`/services/${service.id}`, "DELETE"),
    onSuccess: () => client.invalidateQueries({ queryKey: ["services"] }),
  });
  const phase = phases[service.phase];
  return (
    <li className="space-y-3 rounded-card border border-line bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm leading-relaxed text-muted">
          <p className="text-base font-semibold text-navy">{service.name}</p>
          <p>
            {formatDate(service.startsAt)} · starts {formatTime(service.startsAt)}
          </p>
          <p>
            Sign-in {formatTime(service.opensAt)} to {formatTime(service.closesAt)} · late after{" "}
            {formatTime(service.lateAfter)}
          </p>
        </div>
        <span
          className={cn("shrink-0 rounded-full px-3 py-1 text-sm font-semibold", phase.className)}
        >
          {phase.label}
        </span>
      </div>
      <ErrorText>{remove.error?.message}</ErrorText>
      <div className="flex gap-2.5">
        {confirming ? (
          <>
            <Button
              size="sm"
              variant="plain"
              className="text-absent"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Yes, delete
            </Button>
            <Button size="sm" variant="plain" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="plain" onClick={onEdit}>
              Edit
            </Button>
            <Button size="sm" variant="plain" onClick={() => setConfirming(true)}>
              Delete
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
