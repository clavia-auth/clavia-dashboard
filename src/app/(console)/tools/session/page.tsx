import type { Metadata, Route } from "next";
import Link from "next/link";
import { Fragment } from "react";

import { RelativeTime } from "@/components/app/relative-time";
import { Badge, Card, Identifier, Notice } from "@/components/clavia";
import { RevealToken } from "@/components/tools/reveal-token";
import { DecodedParts } from "@/components/tools/token-parts";
import type { DecodedToken } from "@/core/jwt";
import { signInMethod } from "@/core/sign-in-method";
import { managementApiRegistration } from "@/server/management-api-registration";
import { signedIn } from "@/server/operator";

import { revealAccessToken } from "./actions";
import { decodedSessionToken } from "./data";

export const metadata: Metadata = { title: "Your session" };

/** How many scopes show before the rest are asked for. */
const FIRST_SCOPES = 5;

/**
 * The access token this dashboard sends the Management API for the operator: what the session knows of it, the token
 * itself only when they reveal it (a server action, never with the page), and, when it is a JWT, what it claims.
 */
export default async function SessionPage() {
  const [{ operator, signedInAt, amr }, decoded, registration] = await Promise.all([
    signedIn(),
    decodedSessionToken(),
    managementApiRegistration(),
  ]);
  const method = signInMethod(amr);
  const subject = operator.identity.subject;
  const first = operator.scopes.slice(0, FIRST_SCOPES);
  const rest = operator.scopes.slice(FIRST_SCOPES);
  const settings = registration === null ? null : (`/apis/${encodeURIComponent(registration.id)}` as Route);

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Your session</h1>
          <p className="cl-head-desc">
            The access token this dashboard sends the Management API for you. It is refreshed a minute before it
            expires, and never leaves the dashboard’s server unless you reveal it here.
          </p>
        </div>
      </div>
      <Card title="This session">
        <dl className="cl-facts">
          <dt>Signed in as</dt>
          <dd className="cl-session-who">
            {operator.can("read:users") ? (
              <Link href={`/users/${encodeURIComponent(subject)}` as Route}>{operator.displayName}</Link>
            ) : (
              operator.displayName
            )}
            <Identifier value={subject} shown={short(subject)} name="your user ID" />
          </dd>
          {signedInAt === 0 ? null : (
            <>
              <dt>Signed in</dt>
              <dd>
                <RelativeTime value={new Date(signedInAt).toISOString()} />
                {method === null ? null : `, with ${method}`}
              </dd>
            </>
          )}
          <dt>Token</dt>
          <dd>
            <TokenForm decoded={decoded} />
            {settings === null ? null : (
              <>
                {" · "}
                <Link href={settings}>
                  Change its format<span className="cl-sr-only"> on the Management API’s settings</span>
                </Link>
              </>
            )}
          </dd>
          <dt>Scopes</dt>
          <dd>
            <span className="cl-badges">
              {first.map((scope) => (
                <Badge key={scope} mono>
                  {scope}
                </Badge>
              ))}
            </span>
            {rest.length === 0 ? null : (
              <details className="cl-more-scopes">
                <summary>…and {rest.length} more</summary>
                <span className="cl-badges">
                  {rest.map((scope) => (
                    <Fragment key={scope}>
                      <Badge mono>{scope}</Badge>
                    </Fragment>
                  ))}
                </span>
              </details>
            )}
          </dd>
        </dl>
      </Card>
      <Card title="The token itself">
        <RevealToken reveal={revealAccessToken} />
      </Card>
      {decoded.kind === "invalid" ? (
        <Notice title="This token is opaque, so there is nothing to decode">
          Only Clavia can read it: the Management API looks it up on every call. To read it here, set the Management
          API’s token format to JWT; the next token, after a refresh or a new sign-in, decodes on this page.
        </Notice>
      ) : (
        <DecodedParts decoded={decoded} />
      )}
    </>
  );
}

/** The token's form and, for a JWT, when it expires. */
function TokenForm({ decoded }: { decoded: DecodedToken }) {
  if (decoded.kind !== "jws") return <>{decoded.kind === "jwe" ? "JWT, encrypted" : "Opaque"}</>;
  const exp = typeof decoded.payload === "string" ? undefined : decoded.payload.exp;

  return typeof exp === "number" ? (
    <>
      JWT, expires <RelativeTime value={new Date(exp * 1000).toISOString()} />
    </>
  ) : (
    <>JWT</>
  );
}

/** A user ID's first eight characters, enough to recognise it beside the name. */
function short(id: string): string {
  return id.length > 12 ? `${id.slice(0, 8)}…` : id;
}
