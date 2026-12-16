"use client";

import { useMe } from "@cod/ui";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { pagesFor, Shell } from "@/components/shell";

/** Sends people to the first page they can use. The Phase 3 overview will live here. */
export default function HomePage() {
  const router = useRouter();
  const { me } = useMe();
  const first = me && pagesFor(me)[0]?.href;
  useEffect(() => {
    if (first) router.replace(first);
  }, [first, router]);
  return first ? null : <Shell>{() => null}</Shell>;
}
