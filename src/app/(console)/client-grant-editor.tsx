"use client";

import { TerminalIcon, TriangleAlertIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useId, useState, useTransition } from "react";

import { ConfirmAction } from "@/components/app/confirm-action";
import { CopyButton } from "@/components/app/copy-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { grantCommand, lapsedScopes, narrows } from "@/core/client-grants";
import type { ClientGrant, GrantSubject, Permission } from "@/core/management/schemas";
import { type ActionState, IDLE } from "@/server/action-state";

import { removeClientGrant, setClientGrant } from "./client-grant-actions";

/**
 * One application and one API: whether the application may ask the API for anything, and which of the API's
 * permissions, as itself (a client grant) or for the people it acts for (a user grant). Seen from the application's APIs
 * tab or one of the API's applications tabs, it is the same grant. A system API's grant is shown, never edited: it is
 * written at the shell.
 */
export function ClientGrantEditor({
  clientId,
  resourceServerId,
  audience,
  title,
  href,
  detail,
  badges,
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
  /** What the row is about: the API on an application's tab, the application on an API's. */
  title: string;
  href: Route;
  detail: string;
  badges?: React.ReactNode;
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
  const [removing, setRemoving] = useState(false);
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  useActionFeedback(state);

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

  const heading = (
    <div className="min-w-0 flex-1">
      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <Link href={href} className="hover:underline">
          {title}
        </Link>
        {badges}
        {grant !== null ? <Badge variant="secondary">Authorized</Badge> : null}
      </p>
      <p className="truncate font-mono text-xs text-muted-foreground">{detail}</p>
    </div>
  );

  if (system) {
    const command = grantCommand(
      clientId,
      audience,
      grant?.scopes ?? permissions.map((permission) => permission.value),
      subject,
    );

    return (
      <li className="flex flex-col gap-3 px-6 py-4">
        <div className="flex items-start gap-4">
          {heading}
          <Badge variant="outline">At the shell</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {grant === null
            ? "Not granted. "
            : grant.scopes.length === 0
              ? "Granted with no scope. "
              : `Granted: ${grant.scopes.join(", ")}. `}
          The server&apos;s own APIs administer this deployment, so their grants are written at the shell, never here:
        </p>
        <div className="flex items-start gap-2 rounded-md bg-muted px-3 py-2">
          <TerminalIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <code className="min-w-0 flex-1 font-mono text-xs break-all">{command}</code>
          <CopyButton value={command} label="Copy the command" />
        </div>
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
    <li className="flex flex-col gap-4 px-6 py-4">
      <div className="flex items-start gap-4">
        {heading}
        <div className="flex items-center gap-2">
          <Label htmlFor={`${id}-authorized`} className="text-sm text-muted-foreground">
            Authorized
          </Label>
          <Switch
            id={`${id}-authorized`}
            aria-label={`Authorize ${title}`}
            checked={authorized}
            disabled={!editable || pending}
            onCheckedChange={(on) => {
              if (on) {
                setAuthorized(true);
              } else if (grant !== null) {
                setRemoving(true);
              } else {
                setAuthorized(false);
                setChosen(new Set());
              }
            }}
          />
        </div>
      </div>

      {authorized ? (
        <div className="flex flex-col gap-3">
          {permissions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              The API defines no permission yet: authorized, the application gets a token that carries nothing.
            </p>
          ) : (
            <fieldset className="flex flex-col gap-2" disabled={!editable || pending}>
              <legend className="sr-only">{`Permissions ${title} may ask for`}</legend>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">Permissions</span>
                {editable ? (
                  <>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs"
                      onClick={() => setChosen(new Set(permissions.map((permission) => permission.value)))}
                    >
                      All
                    </Button>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs"
                      onClick={() => setChosen(new Set())}
                    >
                      None
                    </Button>
                  </>
                ) : null}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {permissions.map((permission, index) => (
                  <div key={permission.value} className="flex items-start gap-2">
                    <Checkbox
                      id={`${id}-${String(index)}`}
                      checked={chosen.has(permission.value)}
                      onCheckedChange={(on) => toggle(permission.value, on === true)}
                    />
                    <Label htmlFor={`${id}-${String(index)}`} className="flex flex-col items-start gap-0.5 font-normal">
                      <span className="font-mono text-xs">{permission.value}</span>
                      {permission.description !== "" ? (
                        <span className="text-xs text-muted-foreground">{permission.description}</span>
                      ) : null}
                    </Label>
                  </div>
                ))}
              </div>
            </fieldset>
          )}
          {lapsed.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Also recorded, but no longer defined by the API, so carried by no token: {lapsed.join(", ")}. Saving drops
              them.
            </p>
          ) : null}
          {editable ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {narrowing ? (
                <p className="mr-auto flex items-center gap-1.5 text-xs text-gold-foreground">
                  <TriangleAlertIcon aria-hidden className="size-3.5" />
                  Fewer scopes: {revoked.charAt(0).toLowerCase() + revoked.slice(1)}
                </p>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                disabled={pending || (grant !== null && !changed)}
                onClick={() => {
                  setChosen(new Set(granted));
                  setAuthorized(grant !== null);
                }}
              >
                {grant === null ? "Cancel" : "Reset"}
              </Button>
              <Button
                size="sm"
                disabled={pending || !changed}
                onClick={() =>
                  startTransition(async () => setState(await setClientGrant(clientId, resourceServerId, next, subject)))
                }
              >
                {pending ? <Spinner /> : null}
                {grant === null ? "Authorize" : "Save"}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <ConfirmAction
        open={removing}
        onOpenChange={setRemoving}
        title={`Remove ${title}'s access?`}
        description={
          <>
            {subject === "user"
              ? "The application may no longer act for people on this API once it admits only granted applications."
              : "The application may no longer ask this API for anything, as itself."}{" "}
            {revoked} Authorizing it again starts from no scope.
          </>
        }
        confirm="Remove access"
        destructive
        action={() => removeClientGrant(clientId, resourceServerId, subject)}
      />
    </li>
  );
}
