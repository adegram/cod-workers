"use client";

import { canEditWorker, formatPhone, type Me, type Role, type WorkerRow } from "@cod/core";
import {
  api,
  Avatar,
  Button,
  configQuery,
  departmentsQuery,
  ErrorText,
  Input,
  Select,
} from "@cod/ui";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { Empty, PageTitle } from "@/components/page-title";
import { Shell } from "@/components/shell";
import { WorkerForm } from "./worker-form";

export default function WorkersPage() {
  return <Shell>{(me) => <Workers me={me} />}</Shell>;
}

const roleNames: Record<Role, string> = {
  worker: "Worker",
  usher: "Usher",
  admin: "Admin",
  head_pastor: "Head pastor",
};

function Workers({ me }: { me: Me }) {
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const [departmentId, setDepartmentId] = useState("");
  const [status, setStatus] = useState("active");
  const [openId, setOpenId] = useState<string>();
  const [added, setAdded] = useState<string>();
  const departments = useQuery(departmentsQuery);
  const { data, error } = useQuery({
    queryKey: ["workers", q, departmentId, status],
    queryFn: () =>
      api<WorkerRow[]>(
        `/workers?${new URLSearchParams({ q, status, ...(departmentId && { departmentId }) })}`,
      ),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageTitle title="Workers">
        {openId !== "new" && (
          <Button
            size="sm"
            onClick={() => {
              setOpenId("new");
              setAdded(undefined);
            }}
          >
            Add worker
          </Button>
        )}
      </PageTitle>
      {added && (
        <p role="status" className="rounded-card bg-ontime-soft p-4 text-ontime">
          {added}
        </p>
      )}
      {openId === "new" && (
        <WorkerForm
          onDone={(message) => {
            setOpenId(undefined);
            setAdded(message);
          }}
        />
      )}
      <Input
        type="search"
        aria-label="Search by name or Worker ID"
        placeholder="Name or Worker ID"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-3">
        <Select
          aria-label="Department"
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
        >
          <option value="">All departments</option>
          {departments.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="active">Active</option>
          <option value="inactive">Deactivated</option>
        </Select>
      </div>
      <ErrorText>{error?.message}</ErrorText>
      {!data && !error && <p className="text-muted">Loading…</p>}
      {data && (
        <p className="text-sm text-muted" role="status">
          {data.length === 1 ? "1 worker" : `${data.length} workers`}
        </p>
      )}
      {data?.length === 0 && <Empty>Nobody matches.</Empty>}
      <ul className="space-y-2">
        {data?.map((worker) => (
          <WorkerItem
            key={worker.id}
            worker={worker}
            me={me}
            open={openId === worker.id}
            onToggle={() => setOpenId(openId === worker.id ? undefined : worker.id)}
          />
        ))}
      </ul>
    </>
  );
}

function WorkerItem(props: { worker: WorkerRow; me: Me; open: boolean; onToggle: () => void }) {
  const { worker, me, open, onToggle } = props;
  const [editing, setEditing] = useState(false);
  return (
    <li className="rounded-card border border-line bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
      >
        <Avatar name={worker.fullName} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{worker.fullName}</span>
          <span className="block text-sm text-muted">
            {[worker.department?.name, worker.workerCode].filter(Boolean).join(" · ")}
          </span>
        </span>
        {worker.role !== "worker" && (
          <span className="shrink-0 rounded-full bg-excused-soft px-3 py-1 text-sm font-semibold text-excused">
            {roleNames[worker.role]}
          </span>
        )}
      </button>
      {open && (
        <div className="space-y-4 border-t border-line p-4">
          {editing ? (
            <WorkerForm worker={worker} onDone={() => setEditing(false)} />
          ) : (
            <>
              <dl className="space-y-1 text-sm break-words">
                <Detail label="Phone" value={formatPhone(worker.phone)} />
                <Detail label="WhatsApp" value={worker.whatsapp && formatPhone(worker.whatsapp)} />
                <Detail label="Email" value={worker.email} />
                <Detail label="Position" value={worker.position} />
              </dl>
              {canEditWorker(me, worker) ? (
                <Actions worker={worker} me={me} onEdit={() => setEditing(true)} />
              ) : (
                <p className="text-sm text-muted">Only the head pastor can change this person.</p>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

const Detail = ({ label, value }: { label: string; value: string | null }) =>
  value ? (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0">{value}</dd>
    </div>
  ) : null;

function Actions({ worker, me, onEdit }: { worker: WorkerRow; me: Me; onEdit: () => void }) {
  const client = useQueryClient();
  const [confirming, setConfirming] = useState<"inactive" | Role>();
  const refresh = () => {
    setConfirming(undefined);
    return client.invalidateQueries({ queryKey: ["workers"] });
  };
  const setStatus = useMutation({
    mutationFn: (status: "active" | "inactive") =>
      api(`/workers/${worker.id}/status`, "PUT", { status }),
    onSuccess: refresh,
  });
  const setRole = useMutation({
    mutationFn: (role: Role) => api(`/workers/${worker.id}/role`, "PUT", { role }),
    onSuccess: refresh,
  });
  const busy = setStatus.isPending || setRole.isPending;
  const isMe = worker.id === me.id;
  const leaderRoles = useQuery(configQuery).data?.leaderRoles ?? false;
  const pastor = leaderRoles && me.role === "head_pastor";
  const canSetRole =
    !isMe &&
    worker.status === "active" &&
    worker.role !== "head_pastor" &&
    (worker.role !== "admin" || pastor);

  return (
    <div className="space-y-3">
      <ErrorText>{(setStatus.error ?? setRole.error)?.message}</ErrorText>
      {canSetRole && (
        <Select
          aria-label={`Access for ${worker.fullName}`}
          value={confirming && confirming !== "inactive" ? confirming : worker.role}
          disabled={busy}
          onChange={(e) => {
            const role = e.target.value as Role;
            // Admin access sees everyone's details, so check before giving or removing it.
            if (role === worker.role) setConfirming(undefined);
            else if (role === "admin" || worker.role === "admin") setConfirming(role);
            else setRole.mutate(role);
          }}
        >
          <option value="worker">Worker</option>
          <option value="usher">Usher: can sign others in</option>
          {pastor && <option value="admin">Admin: sees and manages everyone</option>}
        </Select>
      )}
      {confirming ? (
        <div className="space-y-3 rounded-xl bg-page p-4">
          <p className="text-sm">{question(confirming, worker)}</p>
          <div className="flex gap-2.5">
            <Button
              size="sm"
              variant="navy"
              disabled={busy}
              onClick={() =>
                confirming === "inactive"
                  ? setStatus.mutate("inactive")
                  : setRole.mutate(confirming)
              }
            >
              Yes
            </Button>
            <Button size="sm" variant="plain" onClick={() => setConfirming(undefined)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2.5">
          <Button size="sm" variant="plain" onClick={onEdit}>
            Edit
          </Button>
          {!isMe &&
            (worker.status === "active" ? (
              <Button size="sm" variant="plain" onClick={() => setConfirming("inactive")}>
                Deactivate
              </Button>
            ) : (
              <Button
                size="sm"
                variant="navy"
                disabled={busy}
                onClick={() => setStatus.mutate("active")}
              >
                Reactivate
              </Button>
            ))}
        </div>
      )}
    </div>
  );
}

function question(change: "inactive" | Role, worker: WorkerRow) {
  if (change === "inactive") {
    return `Deactivate ${worker.fullName}? They'll be signed out and won't be expected at services. Their record is kept.`;
  }
  return change === "admin"
    ? `Make ${worker.fullName} an admin? They'll see and manage everyone's details.`
    : `Remove admin access from ${worker.fullName}?`;
}
