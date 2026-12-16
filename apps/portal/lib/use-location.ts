"use client";

import type { CheckInInput } from "@cod/core";
import { useCallback, useEffect, useRef } from "react";

type Location = NonNullable<CheckInInput["location"]>;

/**
 * Starts finding the phone as soon as the scanner opens, because a code lasts only
 * seconds. The returned function gives the latest position, waiting briefly for the
 * first one, or undefined if the phone won't say.
 */
export function useLocation(enabled: boolean) {
  const latest = useRef<Location>(undefined);
  const refused = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    if (!("geolocation" in navigator)) {
      refused.current = true;
      return;
    }
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        refused.current = false;
        latest.current = {
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
        };
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) refused.current = true;
      },
      { enableHighAccuracy: true, maximumAge: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);

  return useCallback(async () => {
    const deadline = Date.now() + 10_000;
    while (enabled && !latest.current && !refused.current && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return latest.current;
  }, [enabled]);
}
