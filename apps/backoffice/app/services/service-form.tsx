"use client";

import {
  addDays,
  createServiceSchema,
  isSunday,
  localDate,
  localTime,
  parish,
  type Service,
} from "@cod/core";
import { api, Button, ErrorText, Field, Input } from "@cod/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

function nextSunday() {
  let date = localDate(new Date());
  while (!isSunday(date)) date = addDays(date, 1);
  return date;
}

export function ServiceForm({ service, onDone }: { service?: Service; onDone: () => void }) {
  const client = useQueryClient();
  const [form, setForm] = useState(() =>
    service
      ? {
          name: service.name,
          date: localDate(new Date(service.startsAt)),
          opens: localTime(new Date(service.opensAt)),
          starts: localTime(new Date(service.startsAt)),
          lateAfter: localTime(new Date(service.lateAfter)),
          closes: localTime(new Date(service.closesAt)),
          weeks: 1,
        }
      : {
          name: "First Service",
          date: nextSunday(),
          opens: "04:00",
          starts: "08:00",
          lateAfter: parish.sundayLateAfter as string,
          closes: "12:00",
          weeks: 1,
        },
  );
  const [problem, setProblem] = useState<string>();
  const save = useMutation({
    mutationFn: () =>
      service ? api(`/services/${service.id}`, "PUT", form) : api("/services", "POST", form),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["services"] });
      onDone();
    },
  });
  const bind = (key: "name" | "date" | "opens" | "starts" | "lateAfter" | "closes") => ({
    id: key,
    required: true,
    value: form[key],
    onChange: (e: { target: { value: string } }) => {
      setForm({ ...form, [key]: e.target.value });
      setProblem(undefined);
    },
  });

  return (
    <form
      className="space-y-4 rounded-card border border-line bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const result = createServiceSchema.safeParse(form);
        if (result.success) save.mutate();
        else setProblem(result.error.issues[0]?.message);
      }}
    >
      <Field label="Name" htmlFor="name">
        <Input {...bind("name")} />
      </Field>
      <Field label="Date" htmlFor="date">
        <Input type="date" {...bind("date")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Sign-in opens" htmlFor="opens">
          <Input type="time" {...bind("opens")} />
        </Field>
        <Field label="Service starts" htmlFor="starts">
          <Input type="time" {...bind("starts")} />
        </Field>
        <Field label="Late after" htmlFor="lateAfter">
          <Input type="time" {...bind("lateAfter")} />
        </Field>
        <Field label="Sign-in closes" htmlFor="closes">
          <Input type="time" {...bind("closes")} />
        </Field>
      </div>
      {!service && (
        <Field label="Repeat every week" htmlFor="weeks" hint="number of weeks">
          <Input
            id="weeks"
            type="number"
            inputMode="numeric"
            min={1}
            max={53}
            required
            value={form.weeks || ""}
            onChange={(e) => setForm({ ...form, weeks: Number(e.target.value) })}
          />
        </Field>
      )}
      <ErrorText>{problem ?? save.error?.message}</ErrorText>
      <div className="flex gap-2.5">
        <Button type="submit" disabled={save.isPending}>
          {service ? "Save" : form.weeks > 1 ? `Create ${form.weeks} services` : "Create"}
        </Button>
        <Button variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
