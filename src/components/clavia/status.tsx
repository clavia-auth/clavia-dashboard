import { Check, Info, TriangleAlert, Trash2 } from "lucide-react";

import { STATES, type State } from "./rules";

const ICONS = { check: Check, alert: TriangleAlert, info: Info, trash: Trash2 } as const;

/**
 * A state as a word and a shape, so it reads without colour. There are four, and only four; `children` gives a
 * more exact word ("Active", "Failing") that keeps the state's meaning.
 */
export function StatusChip({ state, children }: { state: State; children?: React.ReactNode }) {
  const Icon = ICONS[STATES[state].icon];
  return (
    <span className={`cl-chip cl-chip-${state}`}>
      <Icon size={14} strokeWidth={2.2} aria-hidden="true" />
      {children ?? STATES[state].label}
    </span>
  );
}

/** A neutral fact about a thing: its kind, its connection, where it comes from. A state is a StatusChip. */
export function Badge({ mono, outline, children }: { mono?: boolean; outline?: boolean; children: React.ReactNode }) {
  const cls = ["cl-badge", mono && "cl-badge-mono", outline && "cl-badge-outline"].filter(Boolean).join(" ");
  return <span className={cls}>{children}</span>;
}

/** Which deployment the operator is acting on, always in the top bar. */
export function EnvironmentBadge({ name, host }: { name: string; host?: string }) {
  return (
    <span className="cl-env">
      <span className="cl-env-name">
        <span className="cl-env-dot" aria-hidden="true" />
        {name}
      </span>
      {host ? <span className="cl-env-host">{host}</span> : null}
    </span>
  );
}

/** One line of the security posture: what is true, what it means, the one thing to do. */
export function PostureCheck({
  state,
  title,
  children,
  action,
}: {
  state: State;
  title: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="cl-check">
      <StatusChip state={state} />
      <div className="cl-check-text">
        <span className="cl-check-title">{title}</span>
        {children ? <span className="cl-check-body">{children}</span> : null}
      </div>
      {action ?? null}
    </div>
  );
}
