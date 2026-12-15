import type { Metadata } from "next";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { Restricted } from "@/components/app/restricted";
import { Badge, Card, EmptyState, Identifier, PostureCheck, StatusChip } from "@/components/clavia";
import { publishedUrl } from "@/core/endpoints";
import { shortKid, signingPosture } from "@/core/keys";
import type { SigningKey } from "@/core/management/schemas";
import { discovery } from "@/server/discovery";
import { signedIn } from "@/server/operator";

import { prepareNextSigningKey, revokeSigningKey, rotateAndRevokeSigningKey, rotateSigningKey } from "./actions";
import { CertificateButton } from "./certificate-dialog";
import { keyCounts, renderedAt, signingKeys } from "./data";
import { KeysFrame } from "./frame";
import { RevocationButton } from "./revocation-button";
import { prepareNextDialog, rotateDialog, signingKeyDoes, signingKeyLeaves } from "./words";

export const metadata: Metadata = { title: "Keys" };

/**
 * The Signing keys tab: whether the next rotation is safe (the posture line), the keys in their rotation, each with its
 * certificate or, retired, a way to revoke it; rotating, and rotating and revoking, in the head.
 */
export default async function SigningKeysPage() {
  const { operator } = await signedIn();
  if (!operator.can("read:signing_keys")) {
    return <Restricted scope="read:signing_keys" what="the keys" />;
  }
  const [listed, counts, metadata] = await Promise.all([signingKeys(), keyCounts(), discovery()]);
  const now = renderedAt();
  const keys = listed.kind === "listed" ? listed.keys : null;
  const active = keys?.find((key) => key.status === "active") ?? null;
  const next = keys?.find((key) => key.status === "next") ?? null;
  const canCreate = operator.can("create:signing_keys");
  const canDelete = operator.can("delete:signing_keys");
  const posture = keys === null ? null : signingPosture(keys, now);
  const jwks = publishedUrl(metadata, "jwks_uri");

  return (
    <KeysFrame
      counts={counts}
      actions={
        active !== null && canCreate ? (
          <>
            <ConsequenceButton
              label="Rotate…"
              variant="primary"
              size="md"
              {...rotateDialog({ active, next, now })}
              action={rotateSigningKey}
            />
            {canDelete ? (
              <RevocationButton
                label="A key may be exposed…"
                size="md"
                revocation={{
                  kind: "rotate-and-revoke",
                  active: { kid: active.kid, created_at: active.created_at },
                  next: next === null ? null : { kid: next.kid, created_at: next.created_at },
                }}
                action={rotateAndRevokeSigningKey}
              />
            ) : null}
          </>
        ) : undefined
      }
    >
      {posture !== null ? (
        <div className="cl-posture">
          <PostureCheck
            state={posture.state}
            title={posture.title}
            action={
              posture.prepareNext && canCreate ? (
                <ConsequenceButton label="Prepare next key…" {...prepareNextDialog()} action={prepareNextSigningKey} />
              ) : undefined
            }
          >
            {posture.body}
          </PostureCheck>
        </div>
      ) : null}
      <Card
        title="Signing keys"
        description={
          jwks === null ? (
            "Every token Clavia issues is signed with the active key. Applications and APIs check signatures with the key set Clavia publishes."
          ) : (
            <>
              Every token Clavia issues is signed with the active key. Applications and APIs check signatures with the
              key set at <Identifier value={jwks} name="the key set's address" />
            </>
          )
        }
        flush
      >
        {listed.kind === "elsewhere" ? (
          <EmptyState title="The signing keys are kept elsewhere">
            {listed.message} Rotating them is done there, by moving the key references in the server&apos;s settings.
          </EmptyState>
        ) : listed.keys.length === 0 ? (
          <EmptyState title="No signing key yet">
            Clavia signs nothing until there is one: issuing a token without a key is an error, and the server never
            makes one on its own. Run <code className="cl-word">bin/clavia keys:generate</code> on the server to make
            the first, with a next key beside it.
          </EmptyState>
        ) : (
          <SigningKeysTable keys={listed.keys} now={now} canRevoke={canDelete} />
        )}
      </Card>
    </KeysFrame>
  );
}

function SigningKeysTable({ keys, now, canRevoke }: { keys: readonly SigningKey[]; now: number; canRevoke: boolean }) {
  return (
    <div className="cl-table-wrap">
      <table className="cl-table cl-keys-table">
        <caption className="cl-sr-only">Signing keys: the next key, the active key, then the retired ones</caption>
        <thead>
          <tr>
            <th scope="col">Key ID</th>
            <th scope="col">Algorithm</th>
            <th scope="col">State</th>
            <th scope="col">What it does</th>
            <th scope="col">Leaves</th>
            <th scope="col">
              <span className="cl-sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {keys.map((key) => {
            const leaves = signingKeyLeaves(key);

            return (
              <tr key={key.kid}>
                <td>
                  <Identifier value={key.kid} shown={shortKid(key.kid)} name={`key ID ${shortKid(key.kid)}`} />
                </td>
                <td>{key.algorithm}</td>
                <td>
                  <SigningState status={key.status} />
                </td>
                <td>{signingKeyDoes(key, now)}</td>
                <td>
                  {leaves ?? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="cl-sr-only">Stays published</span>
                    </>
                  )}
                </td>
                <td className="cl-row-actions">
                  <KeyAction signingKey={key} canRevoke={canRevoke} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** A key's place in the rotation: the next and the active key as states, retired and revoked as plain facts. */
function SigningState({ status }: { status: SigningKey["status"] }) {
  switch (status) {
    case "next":
      return <StatusChip state="recommended">Next</StatusChip>;
    case "active":
      return <StatusChip state="in-place">Active</StatusChip>;
    case "retired":
      return <Badge>Retired</Badge>;
    case "revoked":
      return <Badge outline>Revoked</Badge>;
  }
}

/** A retired key's Revoke… where the operator may; otherwise the key's certificate, when it has one. */
function KeyAction({ signingKey: key, canRevoke }: { signingKey: SigningKey; canRevoke: boolean }) {
  if (key.status === "retired" && canRevoke) {
    return (
      <RevocationButton
        label="Revoke…"
        accessibleName={`Revoke key ${shortKid(key.kid)}`}
        revocation={{ kind: "revoke", key: { kid: key.kid, retired_at: key.retired_at } }}
        action={revokeSigningKey.bind(null, key.kid)}
      />
    );
  }
  if (
    key.status === "revoked" ||
    key.certificate === null ||
    key.certificate_sha1 === null ||
    key.certificate_sha256 === null ||
    key.certificate_valid_until === null
  ) {
    return null;
  }

  return (
    <CertificateButton
      kid={key.kid}
      certificate={key.certificate}
      sha1={key.certificate_sha1}
      sha256={key.certificate_sha256}
      validUntil={key.certificate_valid_until}
    />
  );
}
