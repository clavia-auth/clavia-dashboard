import { Fragment } from "react";

import { RelativeTime } from "@/components/app/relative-time";
import { Badge, Card, Notice, StatusChip } from "@/components/clavia";
import { type Claim, type DecodedJwe, type DecodedJws, typeMeaning, type Validity } from "@/core/jwt";

const VALIDITY: Record<Validity, { state: "in-place" | "attention" | "recommended"; label: string } | null> = {
  valid: { state: "in-place", label: "Valid now" },
  expired: { state: "attention", label: "Expired" },
  not_yet_valid: { state: "recommended", label: "Not valid yet" },
  unbounded: null,
};

/**
 * A decoded token as the Token inspector and Your session show it: its header as facts, each parameter with what it
 * means, then its claims as a table, with where the token stands in time. An encrypted token (JWE) shows its header
 * alone, the only part that can be read without its key.
 */
export function DecodedParts({ decoded }: { decoded: DecodedJws | DecodedJwe }) {
  return (
    <>
      <TokenHeader decoded={decoded} />
      {decoded.kind === "jwe" ? (
        <Notice title="This token is encrypted (JWE)">
          Only its header can be read: the claims are for whoever holds the key it was encrypted to.
        </Notice>
      ) : (
        <TokenClaims decoded={decoded} />
      )}
    </>
  );
}

/** The header's parameters, each with what it means; `typ` says what kind of token it is. */
export function TokenHeader({ decoded }: { decoded: DecodedJws | DecodedJwe }) {
  return (
    <Card title="Header" description={decoded.kind === "jwe" ? "How it is encrypted." : "How it is signed."}>
      <dl className="cl-facts cl-token-facts">
        {decoded.headerClaims.map((claim) => {
          const meaning = claim.name === "typ" ? typeMeaning(claim.value) : null;
          return (
            <Fragment key={claim.name}>
              <dt className="cl-mono">{claim.name}</dt>
              <dd>
                <span className="cl-mono">{shown(claim.value)}</span>
                {meaning === null ? null : <span className="cl-muted"> · {meaning}</span>}
              </dd>
            </Fragment>
          );
        })}
      </dl>
    </Card>
  );
}

/** The payload's claims, each with what it means and, for a time, when that is. */
export function TokenClaims({ decoded }: { decoded: DecodedJws }) {
  const validity = VALIDITY[decoded.validity];

  return (
    <Card
      title="Claims"
      description="What the token claims, unverified."
      actions={validity === null ? undefined : <StatusChip state={validity.state}>{validity.label}</StatusChip>}
      flush
    >
      {typeof decoded.payload === "string" ? (
        <div className="cl-card-pad">
          <p className="cl-text cl-muted">The payload is not a JSON object. As text:</p>
          <pre className="cl-code">{decoded.payload}</pre>
        </div>
      ) : decoded.claims.length === 0 ? (
        <p className="cl-card-pad cl-text cl-muted">The payload claims nothing.</p>
      ) : (
        <div className="cl-table-wrap">
          <table className="cl-table cl-claims-table">
            <thead>
              <tr>
                <th scope="col">Claim</th>
                <th scope="col">Value</th>
                <th scope="col">Meaning</th>
              </tr>
            </thead>
            <tbody>
              {decoded.claims.map((claim) => (
                <tr key={claim.name}>
                  <td className="cl-mono">{claim.name}</td>
                  <td>
                    <ClaimValue claim={claim} />
                  </td>
                  <td className="cl-muted">{claim.description ?? "Specific to the issuer"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function ClaimValue({ claim }: { claim: Claim }) {
  if (claim.name === "scope" && typeof claim.value === "string" && claim.value.trim() !== "") {
    return (
      <span className="cl-badges">
        {claim.value
          .trim()
          .split(/\s+/)
          .map((scope) => (
            <Badge key={scope} mono>
              {scope}
            </Badge>
          ))}
      </span>
    );
  }

  return (
    <>
      <span className="cl-mono cl-break">{shown(claim.value)}</span>
      {claim.time === null ? null : (
        <span className="cl-claim-time">
          <RelativeTime value={new Date(claim.time).toISOString()} />
        </span>
      )}
    </>
  );
}

/** A value as it reads: a string as it is, anything else as JSON. */
function shown(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}
