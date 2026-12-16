"use client";

import {
  formatDate,
  formatTime,
  type LiveFeed,
  parish,
  type QrCode,
  type TodayService,
  worksTheDoor,
} from "@cod/core";
import { api, Avatar, Logo, StatusChip, todayQuery, useMe } from "@cod/ui";
import { useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";

/** For a TV or tablet at the entrance, signed in as an usher or admin. */
export default function DisplayPage() {
  const { me } = useMe();
  const allowed = !!me && me.status === "active" && worksTheDoor(me.role);
  const today = useQuery({ ...todayQuery, refetchInterval: 15_000, enabled: allowed });
  const [chosen, setChosen] = useState<string>();
  useWakeLock();

  if (!allowed) return <Shell>{() => null}</Shell>;
  const services = today.data ?? [];
  const service =
    services.find((s) => s.id === chosen) ??
    services.find((s) => s.phase === "open") ??
    services.find((s) => s.phase === "upcoming") ??
    services.at(-1);

  return (
    <div className="grid min-h-dvh lg:grid-cols-[7fr_9fr]">
      <section className="flex flex-col gap-8 bg-navy p-8 text-white lg:p-12">
        <div className="flex items-center gap-3">
          <Logo />
          <div className="leading-tight">
            <p className="text-lg font-semibold">{parish.name}</p>
            <p className="text-white/70">Worker check-in</p>
          </div>
        </div>
        <div>
          <h1 className="font-heading text-4xl font-bold lg:text-5xl">Scan to sign in</h1>
          <p className="mt-3 text-lg text-white/80">Open the Workers Portal and tap Scan.</p>
        </div>
        <div className="mx-auto w-full max-w-sm shrink-0 rounded-3xl bg-white p-6 text-navy">
          {service?.phase === "open" ? (
            <RotatingCode key={service.id} serviceId={service.id} />
          ) : (
            <p className="flex aspect-square items-center justify-center p-6 text-center text-xl font-semibold">
              {waitingMessage(service, today.isPending)}
            </p>
          )}
        </div>
        <p className="mt-auto flex items-start gap-3 rounded-2xl bg-white/10 p-5 text-white/85">
          <CircleAlert aria-hidden className="mt-0.5 size-6 shrink-0 text-gold" />
          <span>
            <strong className="text-white">Can&apos;t scan?</strong> Tell the usher at the door your
            Worker ID or full name and they&apos;ll sign you in.
          </span>
        </p>
      </section>

      <section className="space-y-6 p-8 lg:p-12">
        {services.length > 1 && (
          <select
            aria-label="Service on this screen"
            className="h-11 rounded-button border border-line bg-card px-4"
            value={service?.id}
            onChange={(e) => setChosen(e.target.value)}
          >
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        {service && <Live key={service.id} serviceId={service.id} />}
      </section>
    </div>
  );
}

function waitingMessage(service: TodayService | undefined, loading: boolean) {
  if (loading) return "Loading…";
  if (!service) return "There's no service today";
  return service.phase === "upcoming"
    ? `Sign-in opens at ${formatTime(service.opensAt)}`
    : `Sign-in for ${service.name} has closed`;
}

/** Fetches each new code as the last one runs out, and never shows one past its time. */
function RotatingCode({ serviceId }: { serviceId: string }) {
  const [code, setCode] = useState<{ token: string; until: number; length: number }>();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const load = async () => {
      let next = 2_000;
      try {
        const { token, refreshInMs } = await api<QrCode>(`/services/${serviceId}/qr`);
        if (stopped) return;
        setCode({ token, until: Date.now() + refreshInMs, length: 10_000 });
        next = refreshInMs + 30;
      } catch {
        // Try again shortly; the old code disappears when its time is up.
      }
      if (!stopped) timer = setTimeout(load, next);
    };
    void load();
    const tick = setInterval(() => setNow(Date.now()), 200);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [serviceId]);

  const left = code ? Math.max(0, code.until - now) : 0;
  // A second's slack, so the code doesn't flicker while its replacement loads.
  if (!code || now > code.until + 1_000) {
    return (
      <p className="flex aspect-square items-center justify-center text-center text-xl font-semibold">
        {code ? "Reconnecting…" : "Loading…"}
      </p>
    );
  }
  return (
    <>
      <QRCodeSVG
        value={code.token}
        level="M"
        fgColor="#13224a"
        title="Sign-in code"
        className="h-auto w-full"
      />
      <div className="mt-5 flex justify-between">
        <span className="text-muted">New code in</span>
        <span className="font-semibold tabular-nums">
          0:{String(Math.ceil(left / 1000)).padStart(2, "0")}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-excused-soft">
        <div
          className="h-full rounded-full bg-gold"
          style={{ width: `${(left / code.length) * 100}%` }}
        />
      </div>
    </>
  );
}

function Live({ serviceId }: { serviceId: string }) {
  const { data, isError } = useQuery({
    queryKey: ["live", serviceId],
    queryFn: () => api<LiveFeed>(`/services/${serviceId}/live`),
    refetchInterval: 3_000,
    refetchIntervalInBackground: true,
  });
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1_000);
    return () => clearInterval(timer);
  }, []);
  if (!data) return <p className="text-muted">{isError ? "Reconnecting…" : "Loading…"}</p>;

  const { service, expected, onTime, late, recent } = data;
  const signedIn = onTime + late;
  const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
  return (
    <>
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1 text-muted">
          <p>{formatDate(service.startsAt, "long")}</p>
          <h2 className="font-heading text-3xl font-bold text-navy">{service.name}</h2>
          <p>
            Starts {formatTime(service.startsAt)} · Workers late after{" "}
            {formatTime(service.lateAfter)}
          </p>
        </div>
        <p className="shrink-0 font-heading text-4xl font-bold">{formatTime(now)}</p>
      </div>
      <dl className="grid gap-4 sm:grid-cols-3">
        <Total label="Signed in" value={signedIn} note={`of ${expected} workers`} />
        <Total
          label="On time"
          value={onTime}
          note={`${share(onTime, signedIn)}% of those signed in`}
          className="text-ontime"
        />
        <Total
          label="Late"
          value={late}
          note={`After ${formatTime(service.lateAfter)}`}
          className="text-late"
        />
      </dl>
      <div className="rounded-card border border-line bg-card">
        <div className="flex justify-between border-b border-line px-6 py-4">
          <h3 className="text-lg font-semibold">Just signed in</h3>
          <span className="text-muted">{isError ? "Reconnecting…" : "Updates live"}</span>
        </div>
        {recent.length === 0 && <p className="px-6 py-5 text-muted">Nobody yet.</p>}
        <ul className="divide-y divide-line">
          {recent.map((person) => (
            <li key={person.id} className="flex items-center gap-4 px-6 py-3">
              <Avatar name={person.fullName} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{person.fullName}</p>
                <p className="text-sm text-muted">
                  {[person.department, person.workerCode].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className="text-muted">{formatTime(person.checkedInAt)}</span>
              <StatusChip status={person.status} />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

const Total = (props: { label: string; value: number; note: string; className?: string }) => (
  <div className="rounded-card border border-line bg-card p-5">
    <dt className="text-sm text-muted">{props.label}</dt>
    <dd>
      <span className={`block font-heading text-4xl font-bold ${props.className ?? ""}`}>
        {props.value}
      </span>
      <span className="text-sm text-muted">{props.note}</span>
    </dd>
  </div>
);

/** Keeps the screen on where the browser allows it. */
function useWakeLock() {
  useEffect(() => {
    const request = () => {
      if (document.visibilityState === "visible") {
        navigator.wakeLock?.request("screen").catch(() => undefined);
      }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => document.removeEventListener("visibilitychange", request);
  }, []);
}
