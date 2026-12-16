"use client";

import { formatDay, type FollowUp } from "@cod/core";
import { api, Avatar, Button, ErrorText, Input } from "@cod/ui";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ContactLinks } from "./contact";

export const followUpsQuery = queryOptions({
  queryKey: ["follow-ups"],
  queryFn: () => api<FollowUp[]>("/follow-ups"),
});

export const FollowUpList = ({ people }: { people: FollowUp[] }) => (
  <ul className="divide-y divide-line">
    {people.map((person) => (
      <FollowUpItem key={person.id} person={person} />
    ))}
  </ul>
);

function FollowUpItem({ person }: { person: FollowUp }) {
  const client = useQueryClient();
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState("");
  const contact = useMutation({
    mutationFn: () => api("/follow-ups", "POST", { userId: person.id, note }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: followUpsQuery.queryKey });
      setNoting(false);
      setNote("");
    },
  });
  return (
    <li className="space-y-3 p-4">
      <div className="flex items-center gap-3">
        <Avatar name={person.fullName} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{person.fullName}</p>
          <p className="text-sm text-muted">
            {[
              person.department,
              person.lastSeen ? `last seen ${formatDay(person.lastSeen)}` : "not seen yet",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-absent-soft px-3 py-1 text-sm font-semibold text-absent">
          {person.missed} missed
        </span>
      </div>
      {person.contacted && (
        <p className="rounded-xl bg-ontime-soft px-4 py-2.5 text-sm break-words text-ontime">
          Contacted {formatDay(person.contacted.at)} by {person.contacted.by}
          {person.contacted.note && `: ${person.contacted.note}`}
        </p>
      )}
      <ErrorText>{contact.error?.message}</ErrorText>
      {noting ? (
        <form
          className="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            contact.mutate();
          }}
        >
          <Input
            aria-label={`Note about ${person.fullName}`}
            placeholder="Note (optional)"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="navy" disabled={contact.isPending}>
              Save
            </Button>
            <Button size="sm" variant="plain" onClick={() => setNoting(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <ContactLinks phone={person.phone} whatsapp={person.whatsapp} />
          <button
            type="button"
            onClick={() => setNoting(true)}
            className="min-h-11 px-2 text-sm font-semibold"
          >
            Mark contacted
          </button>
        </div>
      )}
    </li>
  );
}
