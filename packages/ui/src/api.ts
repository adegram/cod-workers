import type { ApiError, DepartmentOption, Me, SiteConfig, TodayService } from "@cod/core";
import { queryOptions } from "@tanstack/react-query";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: method === "GET" ? undefined : { "content-type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  }).catch(() => {
    throw new Error("Can't reach the server. Check your connection and try again");
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (json as ApiError | null)?.error;
    throw new ApiRequestError(
      response.status,
      error?.code ?? "server_error",
      error?.message ?? "Something went wrong. Please try again",
    );
  }
  return json as T;
}

export const meQuery = queryOptions({ queryKey: ["me"], queryFn: () => api<Me>("/me") });
export const configQuery = queryOptions({
  queryKey: ["config"],
  queryFn: () => api<SiteConfig>("/config"),
  staleTime: Infinity,
});
export const departmentsQuery = queryOptions({
  queryKey: ["departments"],
  queryFn: () => api<DepartmentOption[]>("/departments"),
  staleTime: Infinity,
});
export const todayQuery = queryOptions({
  queryKey: ["services", "today"],
  queryFn: () => api<TodayService[]>("/services/today"),
  refetchInterval: 60_000,
});
