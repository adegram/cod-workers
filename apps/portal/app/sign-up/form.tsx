"use client";

import {
  Button,
  CodeStep,
  ErrorText,
  Field,
  Input,
  PhoneInput,
  Select,
  api,
  departmentsQuery,
} from "@cod/ui";
import { parish, signUpSchema } from "@cod/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const OTHERS = "others";
const empty = {
  fullName: "",
  phone: "",
  email: "",
  department: "",
  otherDepartment: "",
  position: "",
  whatsapp: "",
  consent: false,
};

export function SignUpForm() {
  const router = useRouter();
  const client = useQueryClient();
  const departments = useQuery(departmentsQuery);
  const [form, setForm] = useState(empty);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"details" | "code">("details");
  const [formError, setFormError] = useState<string>();

  const set = (changes: Partial<typeof empty>) => {
    setForm({ ...form, ...changes });
    setFormError(undefined);
  };
  const { department, ...rest } = form;
  const body = { ...rest, departmentId: department === OTHERS ? null : department };

  const send = useMutation({
    mutationFn: () => api("/auth/sign-up", "POST", body),
    onSuccess: () => {
      setCode("");
      setStep("code");
    },
  });
  const verify = useMutation({
    mutationFn: () => api("/auth/sign-up/verify", "POST", { ...body, code }),
    onSuccess: () => {
      client.clear();
      router.replace("/");
    },
  });

  if (step === "code") {
    return (
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          verify.mutate();
        }}
      >
        <CodeStep
          phone={form.phone}
          code={code}
          onChange={setCode}
          onResend={() => send.mutateAsync()}
        />
        <ErrorText>{(verify.error ?? send.error)?.message}</ErrorText>
        <Button type="submit" disabled={verify.isPending || code.length < 6}>
          Finish sign up
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            verify.reset();
            setStep("details");
          }}
        >
          Change my details
        </Button>
      </form>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const result = signUpSchema.safeParse(body);
        if (!result.success) return setFormError(result.error.issues[0]?.message);
        // A code already sent to this number still works, so don't ask for another.
        send.mutate(undefined, {
          onError: (error) => {
            if ("code" in error && error.code === "otp_cooldown" && send.isSuccess) setStep("code");
          },
        });
      }}
    >
      <Field label="Full name" htmlFor="fullName">
        <Input
          id="fullName"
          required
          autoComplete="name"
          value={form.fullName}
          onChange={(e) => set({ fullName: e.target.value })}
        />
      </Field>
      <Field label="Phone number" htmlFor="phone" hint="we'll send a code">
        <PhoneInput
          id="phone"
          required
          autoComplete="tel"
          value={form.phone}
          onChange={(e) => set({ phone: e.target.value })}
        />
      </Field>
      <Field label="Email address" htmlFor="email">
        <Input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={form.email}
          onChange={(e) => set({ email: e.target.value })}
        />
        <p className="mt-2 text-sm text-muted">
          Use your Gmail if you want to sign in with Google.
        </p>
      </Field>
      <Field label="Department" htmlFor="department">
        <Select
          id="department"
          required
          value={department}
          onChange={(e) => set({ department: e.target.value })}
        >
          <option value="" disabled>
            {departments.isPending ? "Loading…" : "Choose your department"}
          </option>
          {departments.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
          <option value={OTHERS}>Others</option>
        </Select>
      </Field>
      {department === OTHERS && (
        <Field label="Which department?" htmlFor="otherDepartment">
          <Input
            id="otherDepartment"
            required
            maxLength={60}
            value={form.otherDepartment}
            onChange={(e) => set({ otherDepartment: e.target.value })}
          />
        </Field>
      )}
      <Field label="Position in the department" htmlFor="position" hint="optional">
        <Input
          id="position"
          maxLength={60}
          placeholder="For example, Alto or Camera"
          value={form.position}
          onChange={(e) => set({ position: e.target.value })}
        />
      </Field>
      <Field label="WhatsApp number" htmlFor="whatsapp" hint="only if different">
        <PhoneInput
          id="whatsapp"
          value={form.whatsapp}
          onChange={(e) => set({ whatsapp: e.target.value })}
        />
      </Field>
      <label className="flex min-h-11 items-start gap-3 text-sm leading-relaxed">
        <input
          type="checkbox"
          required
          className="mt-0.5 size-6 shrink-0 accent-navy"
          checked={form.consent}
          onChange={(e) => set({ consent: e.target.checked })}
        />
        I agree that {parish.name} may keep these details and my attendance, and that church leaders
        and admins can see them.
      </label>
      <ErrorText>
        {formError ??
          send.error?.message ??
          (departments.isError ? "Couldn't load the departments. Refresh the page." : undefined)}
      </ErrorText>
      <Button type="submit" disabled={send.isPending}>
        Continue
      </Button>
      <p className="text-center text-sm text-muted">
        Already registered?{" "}
        <Link
          href="/sign-in"
          className="inline-flex min-h-11 items-center font-semibold text-navy underline"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
