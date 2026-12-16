"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { api, configQuery } from "./api";
import { Button } from "./button";
import { ErrorText } from "./field";

/** Hidden until Google is set up on the server. */
export function GoogleButton() {
  const { data } = useQuery(configQuery);
  const start = useMutation({
    mutationFn: () => api<{ url: string }>("/auth/google", "POST"),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  if (!data?.google) return null;
  return (
    <div className="space-y-4">
      <p className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        or
      </p>
      <Button variant="outline" disabled={start.isPending} onClick={() => start.mutate()}>
        Continue with Google
      </Button>
      <ErrorText>{start.error?.message}</ErrorText>
    </div>
  );
}
