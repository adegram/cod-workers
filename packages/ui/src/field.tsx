import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./utils";

const control =
  "h-[52px] w-full rounded-button border border-line bg-card px-4 text-base text-navy placeholder:text-muted/70";

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-sm font-semibold">
        {label}
        {hint && <span className="font-normal text-muted"> · {hint}</span>}
      </label>
      {children}
    </div>
  );
}

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cn(control, className)} {...props} />
);

export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <div className="relative">
    <select className={cn(control, "appearance-none pr-11", className)} {...props} />
    <ChevronDown
      aria-hidden
      className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2"
    />
  </div>
);

export function PhoneInput(props: Omit<ComponentProps<"input">, "type">) {
  return (
    <div className="flex gap-2">
      <span className="flex h-[52px] shrink-0 items-center rounded-button border border-line bg-card px-4 text-base">
        +234
      </span>
      <Input type="tel" inputMode="tel" placeholder="803 000 0000" {...props} />
    </div>
  );
}

export const ErrorText = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="rounded-xl bg-absent-soft px-4 py-3 text-sm text-absent">
      {children}
    </p>
  ) : null;
