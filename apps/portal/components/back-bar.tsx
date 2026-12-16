import { ChevronLeft } from "lucide-react";
import Link from "next/link";

export const BackBar = ({ title, href = "/" }: { title: string; href?: string }) => (
  <header className="bg-navy px-3 text-white">
    <div className="mx-auto flex h-15 max-w-2xl items-center gap-1">
      <Link href={href} aria-label="Back" className="flex size-11 items-center justify-center">
        <ChevronLeft aria-hidden />
      </Link>
      <h1 className="font-semibold">{title}</h1>
    </div>
  </header>
);
