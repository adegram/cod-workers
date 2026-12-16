"use client";

import { api, Avatar, Button, departmentsQuery, ErrorText, Select } from "@cod/ui";
import { formatPhone, isAdmin, type Me, type PendingWorker } from "@cod/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Shell } from "@/components/shell";

export default function SignUpsPage() {
  return <Shell>{(me) => <SignUps me={me} />}</Shell>;
}

function SignUps({ me }: { me: Me }) {
  const admin = isAdmin(me.role);
  const signUps = useQuery({
    queryKey: ["sign-ups"],
    queryFn: () => api<PendingWorker[]>("/sign-ups"),
  });
  return (
    <>
      <div>
        <p className="text-sm text-muted">
          {admin ? "All departments" : me.hodOf.map((d) => d.name).join(", ")}
        </p>
        <h1 className="font-heading text-2xl font-bold">New sign-ups</h1>
      </div>
      <ErrorText>{signUps.error?.message}</ErrorText>
      {signUps.isPending && <p className="text-muted">Loading…</p>}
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
