"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSignOut } from "./use-me";
import { Logo } from "./brand";

export function TopBar({ title, children }: { title: string; children?: ReactNode }) {
  const signOut = useSignOut();
  return (
    <header className="bg-navy px-5 text-white">
      <div className="mx-auto flex h-15 max-w-2xl items-center justify-between">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 font-semibold">
          <Logo small />
          {title}
        </Link>
        <div className="flex items-center gap-2">
          {children}
          <button type="button" onClick={() => void signOut()} className="min-h-11 px-2 text-sm">
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
