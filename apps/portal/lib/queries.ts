import type { MyRecord, UpcomingService } from "@cod/core";
import { api } from "@cod/ui";
import { queryOptions } from "@tanstack/react-query";

export const recordQuery = (period: "3m" | "year") =>
  queryOptions({
    queryKey: ["my-record", period],
    queryFn: () => api<MyRecord>(`/me/attendance?period=${period}`),
  });

export const upcomingQuery = queryOptions({
  queryKey: ["upcoming"],
  queryFn: () => api<UpcomingService[]>("/me/upcoming"),
});
