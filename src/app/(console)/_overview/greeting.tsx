"use client";

import { useSyncExternalStore } from "react";

/** "Good morning" before noon, "Good afternoon" until six, "Good evening" after, by the browser's own clock. */
export function greetingAt(hour: number): string {
  if (hour < 12) return "Good morning";

  return hour < 18 ? "Good afternoon" : "Good evening";
}

/**
 * The overview's heading, greeting the operator by name. The server does not know the operator's time of day, so it
 * says "Welcome", and the browser says the rest.
 */
export function Greeting({ name }: { name: string }) {
  const hour = useSyncExternalStore(
    subscribe,
    () => new Date().getHours(),
    () => null,
  );

  return (
    <h1 className="cl-head-title">
      {hour === null ? "Welcome" : greetingAt(hour)}, {name}
    </h1>
  );
}

function subscribe(onChange: () => void): () => void {
  const timer = setInterval(onChange, 60_000);

  return () => clearInterval(timer);
}
