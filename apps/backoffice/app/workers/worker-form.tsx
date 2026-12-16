"use client";

import { addWorkerSchema, editWorkerSchema, type WorkerInput, type WorkerRow } from "@cod/core";
import {
  api,
  Button,
  departmentsQuery,
  ErrorText,
  Field,
  Input,
  PhoneInput,
  Select,
} from "@cod/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";

/** Phone numbers are typed after the +234 shown in the box. */
const local = (phone: string | null | undefined) => phone?.replace(/^\+234/, "") ?? "";

export function WorkerForm(props: { worker?: WorkerRow; onDone: (message?: string) => void }) {
  const { worker, onDone } = props;
  const client = useQueryClient();
  const formId = useId();
  const departments = useQuery(departmentsQuery);
  const [form, setForm] = useState({
    fullName: worker?.fullName ?? "",
    phone: local(worker?.phone),
    whatsapp: local(worker?.whatsapp),
    email: worker?.email ?? "",
    departmentId: worker?.department?.id ?? "",
    position: worker?.position ?? "",
  });
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState<string>();
  const save = useMutation({
    mutationFn: async (body: WorkerInput) => {
      if (worker) {
        await api(`/workers/${worker.id}`, "PUT", body);
        return undefined;
      }
      const { workerCode } = await api<{ workerCode: string }>("/workers", "POST", body);
      return `${form.fullName.trim()} is added. Their Worker ID is ${workerCode}.`;
    },
    onSuccess: async (message) => {
      await client.invalidateQueries({ queryKey: ["workers"] });
      onDone(message);
    },
  });
  const bind = (key: keyof typeof form) => ({
    id: `${formId}-${key}`,
    value: form[key],
    onChange: (e: { target: { value: string } }) => {
      setForm({ ...form, [key]: e.target.value });
      setProblem(undefined);
    },
  });
  const changesSignIn =
    worker && (form.phone !== local(worker.phone) || form.email !== (worker.email ?? ""));

  return (
    <form
      noValidate
      className={worker ? "space-y-4" : "space-y-4 rounded-card border border-line bg-card p-4"}
      onSubmit={(e) => {
        e.preventDefault();
        const body = worker ? form : { ...form, consent };
        const result = (worker ? editWorkerSchema : addWorkerSchema).safeParse(body);
        setProblem(result.error?.issues[0]?.message);
        if (result.success) save.mutate(body);
      }}
    >
      <Field label="Full name" htmlFor={`${formId}-fullName`}>
        <Input {...bind("fullName")} />
      </Field>
      <Field label="Phone number" htmlFor={`${formId}-phone`}>
        <PhoneInput {...bind("phone")} />
      </Field>
      <Field label="Department" htmlFor={`${formId}-departmentId`}>
        <Select {...bind("departmentId")}>
          <option value="" disabled>
            Choose a department
          </option>
          {departments.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Position" htmlFor={`${formId}-position`} hint="optional">
        <Input {...bind("position")} />
      </Field>
      <Field label="Email" htmlFor={`${formId}-email`} hint="optional, for Google sign-in">
        <Input type="email" {...bind("email")} />
      </Field>
      <Field label="WhatsApp number" htmlFor={`${formId}-whatsapp`} hint="if different">
        <PhoneInput {...bind("whatsapp")} />
      </Field>
      {!worker && (
        <label className="flex min-h-11 items-start gap-3 text-sm leading-relaxed">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-navy"
          />
          They&apos;ve agreed to the church keeping their contact details and attendance.
        </label>
      )}
      {changesSignIn && (
        <p className="rounded-xl bg-late-soft px-4 py-3 text-sm text-late">
          Changing the phone number or email signs them out everywhere.
        </p>
      )}
      <ErrorText>{problem ?? save.error?.message}</ErrorText>
      <div className="flex gap-2.5">
        <Button type="submit" disabled={save.isPending}>
          {worker ? "Save" : "Add"}
        </Button>
        <Button variant="outline" onClick={() => onDone()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
