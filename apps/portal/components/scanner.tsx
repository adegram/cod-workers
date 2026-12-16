"use client";

import { useEffect, useRef, useState } from "react";

/** The camera view. Reports each code it sees while `active`. */
export function Scanner({ active, onCode }: { active: boolean; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef({ active, onCode });
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    latest.current = { active, onCode };
  });

  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    void (async () => {
      if (!navigator.mediaDevices) {
        setProblem("This browser can't open the camera here. Ask an usher to sign you in.");
        return;
      }
      const { default: QrScanner } = await import("qr-scanner");
      if (gone || !video.current) return;
      const scanner = new QrScanner(
        video.current,
        ({ data }) => {
          if (latest.current.active) latest.current.onCode(data);
        },
        { preferredCamera: "environment", returnDetailedScanResult: true },
      );
      stop = () => scanner.destroy();
      await scanner.start().catch(() => {
        if (!gone) {
          setProblem(
            "We can't use your camera. Allow camera access in your browser settings, or ask an usher to sign you in.",
          );
        }
      });
    })();
    return () => {
      gone = true;
      stop?.();
    };
  }, []);

  const corner = "absolute size-13 border-gold";
  return (
    <div className="relative mx-auto aspect-square w-full max-w-65">
      <div className="absolute inset-0 overflow-hidden rounded-[28px] bg-white/10">
        <video ref={video} muted playsInline className="size-full object-cover" />
        {problem && (
          <p
            role="alert"
            className="absolute inset-0 flex items-center bg-[#1b2547] p-6 text-center text-sm leading-relaxed text-white"
          >
            {problem}
          </p>
        )}
      </div>
      <span className={`${corner} top-0 left-0 rounded-tl-[28px] border-t-[5px] border-l-[5px]`} />
      <span className={`${corner} top-0 right-0 rounded-tr-[28px] border-t-[5px] border-r-[5px]`} />
      <span
        className={`${corner} bottom-0 left-0 rounded-bl-[28px] border-b-[5px] border-l-[5px]`}
      />
      <span
        className={`${corner} right-0 bottom-0 rounded-br-[28px] border-r-[5px] border-b-[5px]`}
      />
    </div>
  );
}
