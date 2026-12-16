"use client";

import { Avatar, Button, configQuery, ErrorText, todayQuery, TopBar, useMe } from "@cod/ui";
import { isAdmin, localTime, worksTheDoor } from "@cod/core";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { MyCards } from "@/components/my-cards";
import { TodayCard } from "@/components/today-card";

const roleNames = { usher: "Usher", admin: "Admin", head_pastor: "Head pastor" };

function greeting() {
  const hour = Number(localTime(new Date()).slice(0, 2));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export default function HomePage() {
  const { me, error, refetch } = useMe();
  const config = useQuery(configQuery);
  const today = useQuery({ ...todayQuery, enabled: me?.status === "active" });
  return (
    <>
      <TopBar title="Workers Portal" />
      <main className="mx-auto max-w-2xl space-y-4 p-5">
        <ErrorText>{error?.message}</ErrorText>
        {!me && !error && <p className="text-muted">Loading…</p>}
        {me && me.status !== "active" && (
          <section className="space-y-4 pt-4">
            <h1 className="font-heading text-2xl font-bold">
              {me.status === "pending" ? "Waiting for approval" : "Your account isn't active"}
            </h1>
            <p className="leading-relaxed text-muted">
              {me.status === "pending"
                ? `Thank you, ${me.fullName}. ${
                    me.department ? `The ${me.department.name} HOD or an admin` : "An admin"
                  } needs to approve you before you can sign in to services.`
                : "Please speak to your HOD or a church admin."}
            </p>
            {me.status === "pending" && (
              <Button variant="navy" onClick={() => void refetch()}>
                Check again
              </Button>
            )}
          </section>
        )}
        {me?.status === "active" && (
          <>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-muted">{greeting()},</p>
                <h1 className="truncate font-heading text-2xl font-bold">{me.fullName}</h1>
                <p className="text-sm text-muted">
                  {[
                    me.workerCode,
                    me.department?.name,
                    me.hodOf.length > 0 && "HOD",
                    me.role !== "worker" && roleNames[me.role],
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Avatar name={me.fullName} />
            </div>
            <ErrorText>{today.error?.message}</ErrorText>
            {today.data?.map((service) => (
              <TodayCard key={service.id} service={service} />
            ))}
            {today.data?.length === 0 && (
              <p className="rounded-card border border-line bg-card p-5 text-muted">
                There&apos;s no service today.
              </p>
            )}
            <MyCards />
            {worksTheDoor(me.role) && (
              <Link
                href="/usher"
                className="flex min-h-16 items-center justify-between rounded-card border border-line bg-card px-5 font-semibold"
              >
                Sign in a worker
                <ArrowRight aria-hidden className="size-5" />
              </Link>
            )}
            {config.data && (isAdmin(me.role) || me.hodOf.length > 0) && (
              <a
                href={config.data.backofficeUrl}
                className="flex min-h-16 items-center justify-between rounded-card bg-navy px-5 font-semibold text-white"
              >
                Backoffice
                <ArrowRight aria-hidden className="size-5" />
              </a>
            )}
          </>
        )}
      </main>
    </>
  );
}
