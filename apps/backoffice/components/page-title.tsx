import type { ReactNode } from "react";

export const PageTitle = (props: { title: string; note?: string; children?: ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div>
      {props.note && <p className="text-sm text-muted">{props.note}</p>}
      <h1 className="font-heading text-2xl font-bold">{props.title}</h1>
    </div>
    {props.children}
  </div>
);

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-card border border-line bg-card p-5 text-muted">{children}</p>
);
