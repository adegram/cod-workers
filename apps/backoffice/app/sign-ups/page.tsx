"use client";

import {
  Avatar,
  Button,
  ErrorText,
  Select,
  TopBar,
  api,
  configQuery,
  departmentsQuery,
  useMe,
} from "@cod/ui";
import { formatPhone, isAdmin, type PendingWorker } from "@cod/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

export default function SignUpsPage() {
  const { me, error } = useMe();
  const portalUrl = useQuery(configQuery).data?.portalUrl;
  const admin = !!me && isAdmin(me.role);
  // The API enforces this too; here it only decides what to show.
  const allowed = !!me && me.status === "active" && (admin || me.hodOf.length > 0);
  const signUps = useQuery({
    queryKey: ["sign-ups"],
    queryFn: () => api<PendingWorker[]>("/sign-ups"),
    enabled: allowed,
  });

  if (me && !allowed) {
    return (
      <>
        <TopBar title="Backoffice" />
        <main className="mx-auto max-w-2xl space-y-4 p-5 pt-9">
          <h1 className="font-heading text-2xl font-bold">You don&apos;t have backoffice access</h1>
          <p className="leading-relaxed text-muted">
            Only HODs, admins and the head pastor can use it. The head pastor gives access.
          </p>
          {portalUrl && (
            <a
              href={portalUrl}
              className="flex h-[52px] items-center justify-center rounded-button bg-navy font-semibold text-white"
            >
              Go to the Workers Portal
            </a>
          )}
        </main>
      </>
    );
  }

  return (
    <>
      <TopBar title="Backoffice">
        {portalUrl && (
          <a href={portalUrl} className="flex min-h-11 items-center px-2 text-sm">
            My portal
          </a>
        )}
      </TopBar>
      <main className="mx-auto max-w-2xl space-y-4 p-5">
        <div>
          <p className="text-sm text-muted">
            {me && (admin ? "All departments" : me.hodOf.map((d) => d.name).join(", "))}
          </p>
          <h1 className="font-heading text-2xl font-bold">New sign-ups</h1>
        </div>
        <ErrorText>{(error ?? signUps.error)?.message}</ErrorText>
        {signUps.isPending && !error && <p className="text-muted">Loading…</p>}
        {signUps.data?.length === 0 && (
          <p className="rounded-card border border-line bg-card p-5 text-muted">
            Nobody is waiting for approval.
          </p>
        )}
        <ul className="space-y-3">
          {signUps.data?.map((person) => (
            <SignUpCard key={person.id} person={person} admin={admin} />
          ))}
        </ul>
      </main>
    </>
  );
}

function SignUpCard({ person, admin }: { person: PendingWorker; admin: boolean }) {
  const client = useQueryClient();
  const [departmentId, setDepartmentId] = useState("");
  const [declining, setDeclining] = useState(false);
  const needsDepartment = !person.department;
  const departments = useQuery({ ...departmentsQuery, enabled: needsDepartment && admin });

  const decide = useMutation({
    mutationFn: (decision: "approve" | "decline") =>
      api(
        `/sign-ups/${person.id}/${decision}`,
        "POST",
        decision === "approve" && departmentId ? { departmentId } : {},
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ["sign-ups"] }),
  });

  return (
    <li className="space-y-4 rounded-card border border-line bg-card p-4">
      <div className="flex items-center gap-3.5">
        <Avatar name={person.fullName} />
        <div className="min-w-0 text-sm text-muted">
          <p className="text-base font-semibold text-navy">{person.fullName}</p>
          <p>
            {[person.department?.name ?? `Others: ${person.otherDepartment}`, person.position]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p>{formatPhone(person.phone)}</p>
          {person.email && <p className="break-all">{person.email}</p>}
        </div>
      </div>
      {needsDepartment && admin && (
        <Select
          aria-label={`Department for ${person.fullName}`}
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
        >
          <option value="" disabled>
            Choose a department
          </option>
          {departments.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      )}
      <ErrorText>{decide.error?.message}</ErrorText>
      <div className="flex gap-2.5">
        {declining ? (
          <>
            <Button
              size="sm"
              variant="plain"
              className="flex-1 text-absent"
              disabled={decide.isPending}
              onClick={() => decide.mutate("decline")}
            >
              Yes, decline
            </Button>
            <Button
              size="sm"
              variant="plain"
              className="flex-1"
              onClick={() => setDeclining(false)}
            >
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              variant="navy"
              className="flex-1"
              disabled={decide.isPending || (needsDepartment && !departmentId)}
              onClick={() => decide.mutate("approve")}
            >
              Approve
            </Button>
            <Button size="sm" variant="plain" className="flex-1" onClick={() => setDeclining(true)}>
              Decline
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
