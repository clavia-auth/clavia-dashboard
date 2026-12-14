"use client";

import { useSyncExternalStore } from "react";

import { clockTime, fullTime } from "./when";

/**
 * When an event happened ({@link clockTime}), in the reader's time zone, the whole instant on hover. Drawn in UTC on
 * the server, then in the browser's zone once it runs, so the page and its hydration agree.
 */
export function EventTime({ value, full = false }: { value: string; full?: boolean }) {
  const now = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 60_000),
    () => null,
  );
  const at = new Date(value);
  // On the server, and while hydrating, the reader's day is not known: the day and the minute, in UTC.
  const shown = full
    ? fullTime(at, now === null ? "UTC" : undefined)
    : now === null
      ? clockTime(at, null, "UTC")
      : clockTime(at, new Date(now * 60_000));
  const whole = fullTime(at, now === null ? "UTC" : undefined);

  return (
    <time dateTime={value} title={full ? undefined : whole} className="cl-time" suppressHydrationWarning>
      {shown}
    </time>
  );
}

function subscribe(onChange: () => void): () => void {
  const timer = setInterval(onChange, 60_000);

  return () => clearInterval(timer);
}
