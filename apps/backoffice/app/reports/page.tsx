"use client";

import { type ApiError, localDate, reportSchema } from "@cod/core";
import { Button, ErrorText, Field, Input } from "@cod/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { PageTitle } from "@/components/page-title";
import { scopeName, Shell } from "@/components/shell";

export default function ReportsPage() {
  return <Shell>{(me) => <Reports scope={scopeName(me)} />}</Shell>;
}

function Reports({ scope }: { scope: string }) {
  const today = localDate(new Date());
  const [range, setRange] = useState({ from: `${today.slice(0, 7)}-01`, to: today });
  const [problem, setProblem] = useState<string>();
  const download = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/reports/attendance.csv?${new URLSearchParams(range)}`);
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ApiError | null;
        throw new Error(body?.error.message ?? "Something went wrong. Please try again");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance-${range.from}-to-${range.to}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
  });
  const bind = (key: "from" | "to") => ({
    id: key,
    type: "date",
    required: true,
    value: range[key],
    onChange: (e: { target: { value: string } }) => {
      setRange({ ...range, [key]: e.target.value });
      setProblem(undefined);
    },
  });
  return (
    <>
      <PageTitle title="Reports" note={scope} />
      <form
        className="space-y-4 rounded-card border border-line bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const result = reportSchema.safeParse(range);
          setProblem(result.error?.issues[0]?.message);
          if (result.success) download.mutate();
        }}
      >
        <p className="leading-relaxed text-muted">
          Every worker&apos;s attendance at each service between these dates, as a file for Excel or
          Google Sheets. It contains personal data, so share it with care.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" htmlFor="from">
            <Input {...bind("from")} />
          </Field>
          <Field label="To" htmlFor="to">
            <Input {...bind("to")} />
          </Field>
        </div>
        <ErrorText>{problem ?? download.error?.message}</ErrorText>
        <Button type="submit" disabled={download.isPending}>
          {download.isPending ? "Preparing…" : "Download CSV"}
        </Button>
      </form>
    </>
  );
}
