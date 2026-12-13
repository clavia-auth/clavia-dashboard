"use client";

import { useEffect, useState } from "react";

import { EnvironmentBadge } from "@/components/clavia";
import { remaining } from "@/core/attention";

/**
 * Where the operator is acting (the deployment's name and the issuer's host) and how long their session has left,
 * on every page, so nobody acts on one deployment believing it is another.
 */
export function TopBar({
  environment,
  host,
  deadline,
  idleMinutes,
}: {
  environment: string | null;
  host: string;
  /** When the session ends at the latest, in milliseconds since the epoch; null when it is not known. */
  deadline: number | null;
  idleMinutes: number;
}) {
  return (
    <header className="cl-topbar">
      {environment !== null ? (
        <EnvironmentBadge name={environment} host={host} />
      ) : (
        <span className="cl-env">
          <span className="cl-env-host">{host}</span>
        </span>
      )}
      <div className="cl-topbar-end">
        {deadline !== null ? <SessionClock deadline={deadline} idleMinutes={idleMinutes} /> : null}
        <a href="https://clavia-auth.github.io/clavia/" target="_blank" rel="noreferrer">
          Docs
        </a>
      </div>
    </header>
  );
}

/** The time left, in the browser's own clock, said again every minute. Nothing until the browser has rendered. */
function SessionClock({ deadline, idleMinutes }: { deadline: number; idleMinutes: number }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const every = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, []);

  if (now === null) return null;
  const left = remaining(deadline, now);
  if (left === null) return <span>Your session has ended</span>;

  return (
    <span title={`At the latest. ${idleMinutes} minutes without use end it sooner.`}>Your session ends in {left}</span>
  );
}
