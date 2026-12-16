import { parish } from "@cod/core";
import type { ReactNode } from "react";
import { cn, initials } from "./utils";

export const Logo = ({ small }: { small?: boolean }) => (
  <span
    aria-hidden
    className={cn(
      "flex shrink-0 items-center justify-center bg-gold font-heading font-bold text-navy",
      small ? "size-8 rounded-[10px] text-xs" : "size-11 rounded-xl text-base",
    )}
  >
    {parish.logoText}
  </span>
);

/** Navy header used by the signed-out screens. */
export function AuthShell({
  product,
  title,
  intro,
  children,
}: {
  product: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <header className="bg-navy px-6 pt-12 pb-9 text-white">
        <div className="mx-auto max-w-md">
          <div className="flex items-center gap-2.5">
            <Logo />
            <div className="leading-tight">
              <p className="font-semibold">{parish.name}</p>
              <p className="text-sm text-white/70">{product}</p>
            </div>
          </div>
          <h1 className="mt-6 font-heading text-3xl font-bold">{title}</h1>
          <p className="mt-2 leading-relaxed text-white/80">{intro}</p>
        </div>
      </header>
      <main className="mx-auto max-w-md px-6 py-7">{children}</main>
    </div>
  );
}

export const Avatar = ({ name }: { name: string }) => (
  <span
    aria-hidden
    className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gold-soft font-semibold text-navy"
  >
    {initials(name)}
  </span>
);
