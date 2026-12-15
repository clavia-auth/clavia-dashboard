"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import { Button, Identifier, Modal, StatusChip } from "@/components/clavia";

import { EventTime } from "./event-time";
import type { AuditRow, Named } from "./rows";

/**
 * The row's way into the event: a chevron button that opens its detail, named for the event and its time so a screen
 * reader tells one row's from another's.
 */
export function AuditEventButton({ row }: { row: AuditRow }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="cl-row-open"
        aria-haspopup="dialog"
        aria-label={`Open ${row.label}, ${row.occurredAt}`}
        onClick={() => setOpen(true)}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
      <AuditEventDialog row={row} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/**
 * One event, whole: its type, its outcome, who acted and through which application, what it was done to, from where
 * and with which browser, its details and its ID; then the audit log filtered on what it names (everything about the
 * target, by the person, through the application). Nothing in it is a secret: Clavia records none.
 */
export function AuditEventDialog({ row, open, onClose }: { row: AuditRow; open: boolean; onClose: () => void }) {
  const titleId = useId();

  return (
    <Modal open={open} onDismiss={onClose} labelledBy={titleId}>
      <div className="cl-dialog">
        <div className="cl-dialog-head">
          <h2 id={titleId} className="cl-dialog-title">
            {row.label}
          </h2>
          <p className="cl-dialog-intro">
            <EventTime value={row.occurredAt} full />
          </p>
        </div>
        <div className="cl-dialog-body">
          <dl className="cl-facts">
            <dt>Event</dt>
            <dd>
              <span className="cl-mono">{row.type}</span>
            </dd>
            <dt>Outcome</dt>
            <dd>
              {row.outcome === "success" ? (
                <StatusChip state="in-place">Succeeded</StatusChip>
              ) : (
                <StatusChip state="attention">Failed</StatusChip>
              )}
            </dd>
            <dt>Who</dt>
            <dd>
              <NamedValue named={row.who} onNavigate={onClose} />
            </dd>
            {row.through !== null ? (
              <>
                <dt>Through</dt>
                <dd>
                  <NamedValue named={row.through} onNavigate={onClose} />
                </dd>
              </>
            ) : null}
            <dt>To what</dt>
            <dd>{row.target === null ? "—" : <NamedValue named={row.target} onNavigate={onClose} />}</dd>
            <dt>From</dt>
            <dd>{row.from === null ? "—" : <span className="cl-mono">{row.from}</span>}</dd>
            <dt>Browser</dt>
            <dd>{row.browser ?? "—"}</dd>
            {row.details.map((detail) => (
              <Detail key={detail.name} name={detail.name} value={detail.value} />
            ))}
            <dt>Event ID</dt>
            <dd>
              <Identifier value={row.id} name="the event ID" />
            </dd>
          </dl>
          {row.everything.length > 0 ? (
            <div className="cl-links">
              {row.everything.map((link) => (
                <Button key={link.href} size="sm" href={link.href} onClick={onClose}>
                  {link.label}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="cl-dialog-foot">
          <span>Recorded by Clavia. Nothing here can be changed.</span>
          <div className="cl-dialog-actions">
            <Button data-autofocus onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Detail({ name, value }: { name: string; value: string }) {
  return (
    <>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </>
  );
}

/** A name, linked to its page where it has one, with what it is after it. */
function NamedValue({ named, onNavigate }: { named: Named; onNavigate: () => void }) {
  const label = <span className={named.mono ? "cl-mono" : undefined}>{named.label}</span>;

  return (
    <>
      {named.href !== null ? (
        <Link href={named.href} onClick={onNavigate}>
          {label}
        </Link>
      ) : (
        label
      )}
      {named.sub !== null ? <span className="cl-muted">{` · ${named.sub}`}</span> : null}
    </>
  );
}
