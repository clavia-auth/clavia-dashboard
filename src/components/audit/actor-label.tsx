import type { ActorName } from "./actor";

/** An actor as a table cell shows it: a name as text, an id nobody named in monospace, as the audit log shows it. */
export function ActorLabel({ name }: Readonly<{ name: ActorName }>) {
  return name.mono ? <span className="cl-mono">{name.label}</span> : <>{name.label}</>;
}
