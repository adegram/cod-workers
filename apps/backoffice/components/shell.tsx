"use client";

import { isAdmin, type Me, parish, worksTheDoor } from "@cod/core";
import { Avatar, cn, configQuery, ErrorText, Logo, useMe, useSignOut } from "@cod/ui";
import { useQuery } from "@tanstack/react-query";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";

const leads = (me: Me) => isAdmin(me.role) || me.hodOf.length > 0;
const admin = (me: Me) => isAdmin(me.role);

/** The API enforces all of this too; here it only decides what to show. */
const pages = [
  { href: "/", label: "Overview", allows: leads },
  { href: "/follow-ups", label: "Needs follow-up", allows: leads },
  { href: "/excuses", label: "Excuses", allows: leads },
  { href: "/sign-ups", label: "Sign-ups", allows: leads },
  { href: "/workers", label: "Workers", allows: admin },
  { href: "/departments", label: "Departments", allows: admin },
  { href: "/services", label: "Services", allows: admin },
  { href: "/display", label: "Entrance screen", allows: (me: Me) => worksTheDoor(me.role) },
  { href: "/reports", label: "Reports", allows: leads },
];

export const pagesFor = (me: Me) =>
  me.status === "active" ? pages.filter((page) => page.allows(me)) : [];

/**
 * Navigation and the access check around a backoffice page. `under` names the page this
 * one belongs to, for pages that aren't in the menu themselves.
 */
export function Shell({
  children,
  under,
  wide,
}: {
  children: (me: Me) => ReactNode;
  under?: string;
  wide?: boolean;
}) {
  const path = usePathname();
  const current = under ?? path;
  const { me, error } = useMe();
  const signOut = useSignOut();
  const portalUrl = useQuery(configQuery).data?.portalUrl;
  const [menu, setMenu] = useState(false);
  const mine = me ? pagesFor(me) : [];
  const allowed = mine.some((page) => page.href === current);

  const links = (
    <>
      {mine.map((page) => (
        <Link
          key={page.href}
          href={page.href}
          aria-current={page.href === current ? "page" : undefined}
          onClick={() => setMenu(false)}
          className={cn(
            "flex min-h-11 items-center rounded-xl px-3 text-sm text-white/85",
            page.href === current && "bg-white/15 font-semibold text-gold",
          )}
        >
          {page.label}
        </Link>
      ))}
      <div className="mt-3 border-t border-white/15 pt-3">
        {portalUrl && (
          <a href={portalUrl} className="flex min-h-11 items-center px-3 text-sm text-white/85">
            My portal
          </a>
        )}
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex min-h-11 w-full items-center px-3 text-sm text-white/85"
        >
          Sign out
        </button>
      </div>
    </>
  );

  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[240px_minmax(0,1fr)]">
      <header className="bg-navy text-white lg:hidden">
        <div className="flex h-15 items-center justify-between px-5">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 font-semibold">
            <Logo small />
            Backoffice
          </Link>
          <button
            type="button"
            aria-label={menu ? "Close menu" : "Open menu"}
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
            className="-mr-2.5 flex size-11 items-center justify-center"
          >
            {menu ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
        {menu && <nav className="px-3 pb-4">{links}</nav>}
      </header>

      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-navy p-4 text-white lg:flex">
        <div className="mb-6 flex items-center gap-3 px-2">
          <Logo />
          <div className="leading-tight">
            <p className="font-heading font-bold">Backoffice</p>
            <p className="text-xs text-white/70">{parish.name}</p>
          </div>
        </div>
        <nav>{links}</nav>
        {me && (
          <div className="mt-auto flex items-center gap-3 border-t border-white/15 px-2 pt-4">
            <Avatar name={me.fullName} />
            <div className="min-w-0 text-sm">
              <p className="truncate font-semibold">{me.fullName}</p>
              <p className="text-xs text-white/70">{scopeName(me)}</p>
            </div>
          </div>
        )}
      </aside>

      <main className={cn("mx-auto w-full space-y-4 p-5 lg:p-8", wide ? "max-w-6xl" : "max-w-2xl")}>
        <ErrorText>{error?.message}</ErrorText>
        {!me && !error && <p className="text-muted">Loading…</p>}
        {me && allowed && children(me)}
        {me && !allowed && <NoAccess portalUrl={portalUrl} />}
      </main>
    </div>
  );
}

export const scopeName = (me: Me) =>
  isAdmin(me.role) ? "All departments" : me.hodOf.map((d) => d.name).join(", ");

const NoAccess = ({ portalUrl }: { portalUrl?: string }) => (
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
