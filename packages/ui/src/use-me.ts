"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, ApiRequestError, meQuery } from "./api";

/** The signed-in person. Sends anyone who is signed out to the sign-in page. */
export function useMe() {
  const router = useRouter();
  const query = useQuery(meQuery);
  const signedOut = query.error instanceof ApiRequestError && query.error.status === 401;
  useEffect(() => {
    if (signedOut) router.replace("/sign-in");
  }, [signedOut, router]);
  return { me: query.data, error: signedOut ? null : query.error, refetch: query.refetch };
}

export function useSignOut() {
  const router = useRouter();
  const client = useQueryClient();
  return async () => {
    await api("/auth/sign-out", "POST");
    client.clear();
    router.replace("/sign-in");
  };
}
