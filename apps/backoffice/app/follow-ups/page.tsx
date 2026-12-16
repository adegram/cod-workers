"use client";

import { ErrorText } from "@cod/ui";
import { useQuery } from "@tanstack/react-query";
import { FollowUpList, followUpsQuery } from "@/components/follow-up-list";
import { Empty, PageTitle } from "@/components/page-title";
import { scopeName, Shell } from "@/components/shell";

export default function FollowUpsPage() {
  return <Shell>{(me) => <FollowUps scope={scopeName(me)} />}</Shell>;
}

function FollowUps({ scope }: { scope: string }) {
  const { data, error } = useQuery(followUpsQuery);
  return (
    <>
      <PageTitle title="Needs follow-up" note={scope} />
      <p className="text-muted">Absent 3 or more Sundays in a row without an approved excuse.</p>
      <ErrorText>{error?.message}</ErrorText>
      {!data && !error && <p className="text-muted">Loading…</p>}
      {data?.length === 0 && <Empty>Nobody needs follow-up.</Empty>}
      {!!data?.length && (
        <div className="rounded-card border border-line bg-card">
          <FollowUpList people={data} />
        </div>
      )}
    </>
  );
}
