"use client";

import { Check, Copy } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useState, useTransition } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useStartOver } from "@/components/app/use-start-over";
import { Badge, Button, Card, ConsequenceDialog, Notice } from "@/components/clavia";
import { grantCommand, lapsedScopes, narrows } from "@/core/client-grants";
import type { ClientGrant, GrantSubject, Permission } from "@/core/management/schemas";
import { type ActionState, IDLE } from "@/server/action-state";

import { removeClientGrant, setClientGrant } from "./client-grant-actions";

/**
 * One application and one API, as a card: whether the application may ask the API for anything, and which of the
 * API's permissions, as itself (a client grant) or for the people it acts for (a user grant). Seen from the
 * application's APIs tab or one of the API's applications tabs, it is the same grant and the same card. A system API's
 * grant is shown, never edited: it is written at the shell, and the card gives the command.
 *
 * Saving fewer scopes, or switching the grant off, revokes what stood on it in Clavia, so either is confirmed first.
 */
export function ClientGrantEditor({
  clientId,
  resourceServerId,
  audience,
  title,
  href,
  detail,
  badges,
  explanation,
  permissions,
  grant,
  system,
  jwt,
  editable,
  subject = "client",
  inEffect = true,
}: {
  clientId: string;
  resourceServerId: string;
  audience: string;
  /** What the card is about: the API on an application's tab, the application on an API's. */
  title: string;
  href: Route;
  detail: string;
  badges?: React.ReactNode;
  /** What the grant means here, in a sentence: whether the API reads it, and how. */
  explanation?: React.ReactNode;
  permissions: readonly Permission[];
  grant: ClientGrant | null;
  system: boolean;
  /** The API's tokens are JWTs: one already issued stays good until it expires, wherever an API checks it alone. */
  jwt: boolean;
  editable: boolean;
  /** A client grant (the application as itself) or a user grant (for the people it acts for). */
  subject?: GrantSubject;
  /** Whether the API reads the grant: a user grant only once the API admits only granted applications. */
  inEffect?: boolean;
}) {
  const id = useId();
  const granted = grant?.scopes ?? [];
  const [authorized, setAuthorized] = useState(grant !== null);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(granted));
  const [confirming, setConfirming] = useState<"remove" | "narrow" | null>(null);
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  useActionFeedback(state, () => setConfirming(null));
  // The grant changed (this save, or another's), or whether the API reads it: the card starts again from it, the
  // outcome kept.
  useStartOver(
    `${grant === null ? "none" : `${grant.updated_at}:${grant.scopes.join(" ")}`}:${String(inEffect)}`,
    () => {
      setAuthorized(grant !== null);
      setChosen(new Set(granted));
    },
  );

  const next = permissions.map((permission) => permission.value).filter((value) => chosen.has(value));
  const changed = grant === null || next.length !== granted.length || granted.some((scope) => !chosen.has(scope));
  const narrowing = inEffect && grant !== null && narrows(granted, next);
  const lapsed = grant === null ? [] : lapsedScopes(grant);
  const held = subject === "user" ? "for people " : "";
  const revoked = !inEffect
    ? "Nothing is revoked: the API reads user grants only once it admits only granted applications."
    : jwt
      ? `Its opaque tokens ${held}on this API are revoked; a JWT it already holds stays good until it expires, wherever the API checks it alone.`
      : `The tokens it holds ${held}on this API are revoked at once.`;
  const save = () =>
    startTransition(async () => setState(await setClientGrant(clientId, resourceServerId, next, subject)));
  const remove = () =>
    startTransition(async () => setState(await removeClientGrant(clientId, resourceServerId, subject)));

  const heading = <Link href={href}>{title}</Link>;
  const description = (
    <>
      <span className="cl-mono cl-break">{detail}</span>
      {badges ? <span className="cl-badges">{badges}</span> : null}
    </>
  );

  if (system) {
    const command = grantCommand(
      clientId,
      audience,
      grant?.scopes ?? permissions.map((permission) => permission.value),
      subject,
    );

    return (
      <li>
        <Card title={heading} description={description} actions={<Badge>At the shell</Badge>}>
          <Notice title="Granted from the server's shell only">
            The server&apos;s own APIs administer this deployment, so nobody widens access to them from the console. Run
            the command in Clavia&apos;s directory, on the server.
          </Notice>
          <dl className="cl-facts">
            <dt>Granted now</dt>
            <dd>
              {grant === null ? (
                <span className="cl-muted">Nothing</span>
              ) : grant.scopes.length === 0 ? (
                <span className="cl-muted">No scope</span>
              ) : (
                <span className="cl-badges">
                  {grant.scopes.map((scope) => (
                    <Badge key={scope} mono>
                      {scope}
                    </Badge>
                  ))}
                </span>
              )}
            </dd>
          </dl>
          <ShellCommand command={command} />
        </Card>
      </li>
    );
  }

  const toggle = (value: string, on: boolean) =>
    setChosen((current) => {
      const updated = new Set(current);
      if (on) {
        updated.add(value);
      } else {
        updated.delete(value);
      }

      return updated;
    });

  return (
    <li>
      <Card
        title={heading}
        description={description}
        actions={
          editable ? (
            <div className="cl-toggle">
              <input
                id={`${id}-authorized`}
                type="checkbox"
                role="switch"
                className="cl-switch"
                aria-label={`Authorize ${title}`}
                checked={authorized}
                disabled={pending}
                onChange={(event) => {
                  if (event.target.checked) {
                    setAuthorized(true);
                  } else if (grant !== null) {
                    setConfirming("remove");
                  } else {
                    setAuthorized(false);
                    setChosen(new Set());
                  }
                }}
              />
              <label htmlFor={`${id}-authorized`} className="cl-field-label">
                Authorized
              </label>
            </div>
          ) : grant !== null ? (
            <Badge>Authorized</Badge>
          ) : (
            <Badge outline>Not authorized</Badge>
          )
        }
        footer={
          editable && authorized ? (
            <>
              <Button
                variant="quiet"
                disabled={pending || (grant !== null && !changed)}
                onClick={() => {
                  setChosen(new Set(granted));
                  setAuthorized(grant !== null);
                }}
              >
                {grant === null ? "Cancel" : "Discard"}
              </Button>
              <Button
                variant="primary"
                disabled={pending || !changed}
                aria-busy={pending}
                onClick={() => (narrowing ? setConfirming("narrow") : save())}
              >
                {grant === null ? "Authorize" : "Save"}
              </Button>
            </>
          ) : null
        }
      >
        {explanation ? <p className="cl-text">{explanation}</p> : null}
        {!authorized ? (
          <p className="cl-text cl-muted">
            {subject === "user"
              ? `Not authorized: it may not carry anything of this API for people${inEffect ? "" : ", once only granted applications are admitted"}.`
              : "Not authorized: it may not ask this API for anything, as itself."}
          </p>
        ) : permissions.length === 0 ? (
          <p className="cl-text cl-muted">
            The API defines no permission yet: authorized, the application gets a token that carries nothing.
          </p>
        ) : editable ? (
          <fieldset className="cl-options" disabled={pending}>
            <legend className="cl-legend">
              <span className="cl-label">Permissions</span>
              <Button size="sm" variant="quiet" onClick={() => setChosen(new Set(permissions.map((p) => p.value)))}>
                All
              </Button>
              <Button size="sm" variant="quiet" onClick={() => setChosen(new Set())}>
                None
              </Button>
            </legend>
            <div className="cl-checks">
              {permissions.map((permission) => (
                <label key={permission.value}>
                  <input
                    type="checkbox"
                    checked={chosen.has(permission.value)}
                    onChange={(event) => toggle(permission.value, event.target.checked)}
                  />
                  <span>
                    <span className="cl-mono">{permission.value}</span>
                    {permission.description !== "" ? <span className="cl-sub">{permission.description}</span> : null}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <dl className="cl-facts">
            <dt>Permissions</dt>
            <dd>
              {granted.length === 0 ? (
                <span className="cl-muted">No scope</span>
              ) : (
                <span className="cl-badges">
                  {granted.map((scope) => (
                    <Badge key={scope} mono>
                      {scope}
                    </Badge>
                  ))}
                </span>
              )}
            </dd>
          </dl>
        )}
        {lapsed.length > 0 ? (
          <p className="cl-text cl-muted">
            Also recorded, but no longer defined by the API, so carried by no token: {lapsed.join(", ")}. Saving drops
            them.
          </p>
        ) : null}
      </Card>

      <ConsequenceDialog
        open={confirming !== null}
        pending={pending}
        title={confirming === "remove" ? `Remove ${title}'s access?` : `Take scopes away from ${title}?`}
        steps={
          confirming === "remove"
            ? [
                subject === "user"
                  ? "The application may no longer act for people on this API once it admits only granted applications."
                  : "The application may no longer ask this API for anything, as itself.",
                "Authorizing it again starts from no scope.",
              ]
            : [`It keeps ${next.length === 0 ? "no scope" : next.join(", ")}.`]
        }
        stops={
          confirming === "remove" ? revoked : `${granted.filter((scope) => !chosen.has(scope)).join(", ")}. ${revoked}`
        }
        keeps={
          confirming === "remove"
            ? "Its access to other APIs, and its grants of the other kind."
            : "The scopes still ticked, and its access to other APIs."
        }
        requirement="Needs update:client_grants: you hold it."
        confirmLabel={confirming === "remove" ? "Remove access" : "Save fewer scopes"}
        onConfirm={confirming === "remove" ? remove : save}
        onCancel={() => setConfirming(null)}
      />
    </li>
  );
}

/** A command the operator runs at Clavia's shell, with a button that copies it. */
export function ShellCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (copied === "idle") return;
    const timer = setTimeout(() => setCopied("idle"), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="cl-command">
      <pre className="cl-code">{command}</pre>
      <Button
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(command);
            setCopied("copied");
          } catch {
            setCopied("failed");
          }
        }}
      >
        {copied === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        {copied === "copied" ? "Copied" : "Copy the command"}
      </Button>
      <span role="status" className="cl-sr-only">
        {copied === "failed" ? "The clipboard is not available here." : ""}
      </span>
    </div>
  );
}
