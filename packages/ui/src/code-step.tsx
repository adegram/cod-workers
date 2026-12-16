"use client";

import { formatPhone, normalizePhone } from "@cod/core";
import { useEffect, useState } from "react";
import { cn } from "./utils";

const RESEND_SECONDS = 60;

/** Six boxes drawn over one real input, so SMS autofill and paste work. */
export function CodeStep({
  phone,
  code,
  onChange,
  onResend,
}: {
  phone: string;
  code: string;
  onChange: (code: string) => void;
  onResend: () => Promise<unknown>;
}) {
  const [left, setLeft] = useState(RESEND_SECONDS);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const normalized = normalizePhone(phone);
  return (
    <div>
      <label htmlFor="code" className="block text-sm font-semibold">
        6-digit code
      </label>
      <p className="mt-1 mb-2.5 text-sm text-muted">
        Sent by SMS to {normalized ? formatPhone(normalized) : phone}
      </p>
      <div className="relative">
        <input
          id="code"
          autoFocus
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          value={code}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="peer absolute inset-0 z-10 w-full cursor-text opacity-0"
        />
        <div
          aria-hidden
          className="grid grid-cols-6 gap-2 rounded-xl peer-focus:outline-3 peer-focus:outline-offset-4 peer-focus:outline-gold"
        >
          {Array.from({ length: 6 }, (_, i) => (
            <span
              key={i}
              className={cn(
                "flex h-[54px] items-center justify-center rounded-xl bg-card text-2xl font-semibold",
                code[i] ? "border-2 border-navy" : "border border-line",
              )}
            >
              {code[i]}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-1 flex min-h-11 items-center text-sm text-muted">
        {left > 0 ? (
          <span>Didn&apos;t get it? Resend in 0:{String(left).padStart(2, "0")}</span>
        ) : (
          <button
            type="button"
            className="min-h-11 font-semibold text-navy underline"
            onClick={() =>
              void onResend().then(
                () => setLeft(RESEND_SECONDS),
                () => undefined,
              )
            }
          >
            Send a new code
          </button>
        )}
      </div>
    </div>
  );
}
