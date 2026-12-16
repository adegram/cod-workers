"use client";

import { isAdmin, type Me, worksTheDoor } from "@cod/core";
import { cn, configQuery, ErrorText, TopBar, useMe } from "@cod/ui";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The API enforces all of this too; here it only decides what to show. */
const pages = [
  {
    href: "/sign-ups",
    label: "Sign-ups",
    allows: (me: Me) => isAdmin(me.role) || me.hodOf.length > 0,
  },
  { href: "/services", label: "Services", allows: (me: Me) => isAdmin(me.role) },
  { href: "/display", label: "Entrance screen", allows: (me: Me) => worksTheDoor(me.role) },
];

export const pagesFor = (me: Me) =>
  me.status === "active" ? pages.filter((page) => page.allows(me)) : [];

/** Header, navigation and the access check around a backoffice page. */
export function Shell({ children }: { children: (me: Me) => ReactNode }) {
  const path = usePathname();
  const { me, error } = useMe();
  const portalUrl = useQuery(configQuery).data?.portalUrl;
  const mine = me ? pagesFor(me) : [];
  const allowed = mine.some((page) => page.href === path);

  return (
    <>
      <TopBar title="Backoffice">
        {portalUrl && (
          <a href={portalUrl} className="flex min-h-11 items-center px-2 text-sm">
            My portal
          </a>
        )}
      </TopBar>
      {mine.length > 1 && (
        <nav className="border-b border-line bg-card px-5">
          <div className="mx-auto flex max-w-2xl gap-5">
            {mine.map((page) => (
              <Link
                key={page.href}
                href={page.href}
                aria-current={page.href === path ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center border-b-[3px] border-transparent text-sm text-muted",
                  page.href === path && "border-gold font-semibold text-navy",
                )}
              >
                {page.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
      <main className="mx-auto max-w-2xl space-y-4 p-5">
        <ErrorText>{error?.message}</ErrorText>
        {!me && !error && <p className="text-muted">Loading…</p>}
        {me && allowed && children(me)}
        {me && !allowed && <NoAccess portalUrl={portalUrl} />}
      </main>
    </>
  );
}

export const NoAccess = ({ portalUrl }: { portalUrl?: string }) => (
  <section className="space-y-4 pt-4">
    <h1 className="font-heading text-2xl font-bold">You don&apos;t have access to this</h1>
    <p className="leading-relaxed text-muted">
      The backoffice is for HODs, admins and the head pastor. The head pastor gives access.
    </p>
    {portalUrl && (
      <a
        href={portalUrl}
        className="flex h-[52px] items-center justify-center rounded-button bg-navy font-semibold text-white"
      >
        Go to the Workers Portal
      </a>
    )}
  </section>
);
