"use client";

import { type CheckInResult, formatTime, type QrCode } from "@cod/core";
import { api, Button, configQuery, todayQuery, useMe } from "@cod/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Recognised } from "@/components/recognised";
import { Scanner } from "@/components/scanner";
import { useLocation } from "@/lib/use-location";

export default function ScanPage() {
  useMe(); // Sends anyone signed out to sign in.
  const client = useQueryClient();
  const config = useQuery(configQuery);
  const today = useQuery(todayQuery);
  const getLocation = useLocation(config.data?.geofence ?? false);
  const [showHelp, setShowHelp] = useState(false);
  /** After an error the same code stays in view, so wait before trying it again. */
  const [paused, setPaused] = useState(false);

  const checkIn = useMutation({
    mutationFn: async (token: string) =>
      api<CheckInResult>("/checkins", "POST", { token, location: await getLocation() }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: todayQuery.queryKey });
      void client.invalidateQueries({ queryKey: ["my-record"] });
    },
    onError: () => {
      setPaused(true);
      setTimeout(() => setPaused(false), 2_500);
    },
  });
  const simulate = async () => checkIn.mutate((await api<QrCode>("/dev/qr")).token);

  if (checkIn.data) return <Recognised result={checkIn.data} />;

  const service = today.data?.find((s) => s.phase === "open");
  return (
    <div className="min-h-dvh bg-[#0b142d] text-white">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 pt-4 pb-7">
        <div className="flex items-center gap-2">
          <Link href="/" aria-label="Back" className="flex size-11 items-center justify-center">
            <ChevronLeft aria-hidden />
          </Link>
          <h1 className="font-heading text-xl font-bold">Scan to sign in</h1>
        </div>
        {today.data && (
          <div className="flex justify-between rounded-2xl bg-white/8 px-4 py-3.5">
            {service ? (
              <>
                <div>
                  <p className="text-xs text-white/70">Today</p>
                  <p className="font-semibold">
                    {service.name} · {formatTime(service.startsAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-white/70">Sign in by</p>
                  <p className="font-semibold text-gold">{formatTime(service.lateAfter)}</p>
                </div>
              </>
            ) : (
              <p>Sign-in isn&apos;t open for any service right now.</p>
            )}
          </div>
        )}
        <div className="my-auto space-y-6 text-center">
          <Scanner
            active={config.isSuccess && !checkIn.isPending && !paused}
            onCode={(code) => checkIn.mutate(code)}
          />
          <div aria-live="polite" className="min-h-24">
            {checkIn.isPending && <p className="text-lg font-semibold">Signing you in…</p>}
            {checkIn.error && !checkIn.isPending && (
              <p className="rounded-xl bg-absent-soft px-4 py-3 text-absent">
                {checkIn.error.message}
              </p>
            )}
            {checkIn.isIdle && (
              <>
                <p className="text-lg font-semibold">Point at the QR code on the entrance screen</p>
                <p className="mt-2 text-sm text-white/70">
                  {config.data?.geofence
                    ? "If asked, allow camera and location. We check you're at church and don't save where you are."
                    : "If asked, allow camera access in your browser."}
                </p>
              </>
            )}
          </div>
        </div>
        <div className="space-y-2.5">
          {process.env.NODE_ENV === "development" && (
            <Button onClick={() => void simulate()} disabled={checkIn.isPending}>
              Simulate a scan
            </Button>
          )}
          {showHelp && (
            <p role="status" className="rounded-2xl bg-white/8 p-4 text-sm leading-relaxed">
              Tell the usher at the door your Worker ID or full name. They&apos;ll sign you in.
            </p>
          )}
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            className="h-[52px] w-full rounded-button border border-white/25"
          >
            Can&apos;t scan? An usher can sign you in
          </button>
        </div>
      </main>
    </div>
  );
}
