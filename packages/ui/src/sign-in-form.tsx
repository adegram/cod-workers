"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CodeStep } from "./code-step";
import { GoogleButton } from "./google-button";
import { Button } from "./button";
import { ErrorText, Field, PhoneInput } from "./field";
import { api } from "./api";

/** Pass signUp only in the app that has a sign-up page. */
export function SignInForm({ googleError, signUp }: { googleError?: string; signUp?: boolean }) {
  const router = useRouter();
  const client = useQueryClient();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);

  const send = useMutation({
    mutationFn: () => api("/auth/otp/request", "POST", { phone }),
    onSuccess: () => {
      setCode("");
      setCodeSent(true);
    },
  });
  const verify = useMutation({
    mutationFn: () => api("/auth/otp/verify", "POST", { phone, code }),
    onSuccess: () => {
      client.clear();
      router.replace("/");
    },
  });
  const busy = send.isPending || verify.isPending;
  const error = verify.error ?? send.error;

  return (
    <div className="space-y-5">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (codeSent) verify.mutate();
          else send.mutate();
        }}
      >
        <Field label="Phone number" htmlFor="phone">
          <PhoneInput
            id="phone"
            required
            autoComplete="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setCodeSent(false);
              verify.reset();
            }}
          />
        </Field>
        {codeSent && (
          <>
            <CodeStep
              phone={phone}
              code={code}
              onChange={setCode}
              onResend={() => send.mutateAsync()}
            />
            <p className="text-sm text-muted">
              No code? This number may not be registered yet.
              {signUp && (
                <>
                  {" "}
                  <Link href="/sign-up" className="font-semibold text-navy underline">
                    Sign up
                  </Link>
                </>
              )}
            </p>
          </>
        )}
        <ErrorText>{error?.message ?? (codeSent ? undefined : googleError)}</ErrorText>
        <Button type="submit" disabled={busy || (codeSent && code.length < 6)}>
          {codeSent ? "Sign in" : "Send code"}
        </Button>
      </form>
      <GoogleButton />
      {signUp && (
        <Link
          href="/sign-up"
          className="flex min-h-14 items-center justify-between rounded-card border border-line bg-card px-4 text-sm"
        >
          <span className="text-muted">New worker?</span>
          <span className="font-semibold underline">Sign up</span>
        </Link>
      )}
    </div>
  );
}
