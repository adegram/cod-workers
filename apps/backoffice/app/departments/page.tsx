"use client";

import type { DepartmentRow, WorkerRow } from "@cod/core";
import { api, Button, configQuery, ErrorText, Input, Select } from "@cod/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { PageTitle } from "@/components/page-title";
import { Shell } from "@/components/shell";

export default function DepartmentsPage() {
  const leaderRoles = useQuery(configQuery).data?.leaderRoles ?? false;
  return (
    <Shell>
      {(me) => (
        <Departments leaderRoles={leaderRoles} pastor={leaderRoles && me.role === "head_pastor"} />
      )}
    </Shell>
  );
}

/** Runs a change, then refreshes every list that shows departments. */
function useChange<T>(change: (input: T) => Promise<unknown>, after?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["departments"] });
      after?.();
    },
  });
}

type Access = { leaderRoles: boolean; pastor: boolean };

function Departments({ leaderRoles, pastor }: Access) {
  const [adding, setAdding] = useState(false);
  const { data, error } = useQuery({
    queryKey: ["departments", "manage"],
    queryFn: () => api<DepartmentRow[]>("/departments/manage"),
  });
  const add = useChange(
    (name: string) => api("/departments", "POST", { name }),
    () => setAdding(false),
  );
  return (
    <>
      <PageTitle title="Departments">
        {!adding && (
          <Button size="sm" onClick={() => setAdding(true)}>
            Add department
          </Button>
        )}
      </PageTitle>
      {leaderRoles && !pastor && <p className="text-muted">Only the head pastor appoints HODs.</p>}
      {adding && (
        <div className="rounded-card border border-line bg-card p-4">
          <NameForm
            pending={add.isPending}
            error={add.error?.message}
            onSave={(name) => add.mutate(name)}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}
      <ErrorText>{error?.message}</ErrorText>
      {!data && !error && <p className="text-muted">Loading…</p>}
      <ul className="space-y-3">
        {data?.map((d) => (
          <DepartmentItem key={d.id} department={d} leaderRoles={leaderRoles} pastor={pastor} />
        ))}
      </ul>
    </>
  );
}

function NameForm(props: {
  initial?: string;
  pending: boolean;
  error?: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(props.initial ?? "");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSave(name);
      }}
    >
      <Input
        aria-label="Department name"
        placeholder="Department name"
        required
        maxLength={60}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <ErrorText>{props.error}</ErrorText>
      <div className="flex gap-2.5">
        <Button type="submit" size="sm" variant="navy" disabled={props.pending}>
          Save
        </Button>
        <Button size="sm" variant="plain" onClick={props.onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function DepartmentItem({
  department,
  leaderRoles,
  pastor,
}: Access & { department: DepartmentRow }) {
  const [mode, setMode] = useState<"view" | "rename" | "hod" | "delete">("view");
  const close = () => setMode("view");
  const path = `/departments/${department.id}`;
  const rename = useChange((name: string) => api(path, "PUT", { name }), close);
  const remove = useChange(() => api(path, "DELETE"));
  return (
    <li className="space-y-3 rounded-card border border-line bg-card p-4">
      <div>
        <p className="font-semibold">{department.name}</p>
        <p className="text-sm text-muted">
          {leaderRoles && (department.hod ? `HOD: ${department.hod.fullName} · ` : "No HOD yet · ")}
          {department.workers === 1 ? "1 worker" : `${department.workers} workers`}
        </p>
      </div>
      {mode === "rename" && (
        <NameForm
          initial={department.name}
          pending={rename.isPending}
          error={rename.error?.message}
          onSave={(name) => rename.mutate(name)}
          onCancel={close}
        />
      )}
      {mode === "hod" && <HodForm department={department} onDone={close} />}
      {mode === "delete" && (
        <>
          <ErrorText>{remove.error?.message}</ErrorText>
          <div className="flex gap-2.5">
            <Button
              size="sm"
              variant="plain"
              className="text-absent"
              disabled={remove.isPending}
              onClick={() => remove.mutate(undefined)}
            >
              Yes, delete
            </Button>
            <Button size="sm" variant="plain" onClick={close}>
              Cancel
            </Button>
          </div>
        </>
      )}
      {mode === "view" && (
        <div className="flex flex-wrap gap-2.5">
          {pastor && (
            <Button size="sm" variant="navy" onClick={() => setMode("hod")}>
              {department.hod ? "Change HOD" : "Appoint HOD"}
            </Button>
          )}
          <Button size="sm" variant="plain" onClick={() => setMode("rename")}>
            Rename
          </Button>
          {department.workers === 0 && (
            <Button size="sm" variant="plain" onClick={() => setMode("delete")}>
              Delete
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function HodForm({ department, onDone }: { department: DepartmentRow; onDone: () => void }) {
  const [userId, setUserId] = useState(department.hod?.id ?? "");
  const workers = useQuery({
    queryKey: ["workers", "", department.id, "active"],
    queryFn: () => api<WorkerRow[]>(`/workers?departmentId=${department.id}`),
  });
  const save = useChange(
    () => api(`/departments/${department.id}/hod`, "PUT", { userId: userId || null }),
    onDone,
  );
  const choices = workers.data?.map(({ id, fullName }) => ({ id, fullName })) ?? [];
  // An HOD can belong to another department, so keep them in the list.
  if (department.hod && !choices.some((w) => w.id === department.hod!.id)) {
    choices.unshift(department.hod);
  }
  return (
    <div className="space-y-3">
      <Select
        aria-label={`HOD of ${department.name}`}
        value={userId}
        onChange={(e) => setUserId(e.target.value)}
      >
        <option value="">No HOD</option>
        {choices.map((w) => (
          <option key={w.id} value={w.id}>
            {w.fullName}
          </option>
        ))}
      </Select>
      <p className="text-sm text-muted">
        The HOD sees {department.name}&apos;s attendance and phone numbers, approves its sign-ups,
        and handles its excuses and follow-ups.
      </p>
      <ErrorText>{(workers.error ?? save.error)?.message}</ErrorText>
      <div className="flex gap-2.5">
        <Button
          size="sm"
          variant="navy"
          disabled={save.isPending}
          onClick={() => save.mutate(undefined)}
        >
          Save
        </Button>
        <Button size="sm" variant="plain" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
