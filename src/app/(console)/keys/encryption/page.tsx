import type { Metadata } from "next";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { Restricted } from "@/components/app/restricted";
import { Badge, Card, EmptyState, Identifier, Notice, StatusChip } from "@/components/clavia";
import { formatDate } from "@/core/connections";
import { shortKid } from "@/core/keys";
import type { EncryptionKey } from "@/core/management/schemas";
import { signedIn } from "@/server/operator";

import { prepareNextEncryptionKey, rotateEncryptionKey } from "../actions";
import { encryptionKeys, keyCounts, renderedAt } from "../data";
import { KeysFrame } from "../frame";
import { encryptionState, prepareNextEncryptionDialog, rotateEncryptionDialog } from "../words";

export const metadata: Metadata = { title: "Encryption keys" };

/**
 * The Encryption keys tab: the keys applications encrypt their requests to (RFC 9101 §6.1), rotated on their own,
 * apart from the signing keys; a retired key still opens requests for its grace period.
 */
export default async function EncryptionKeysPage() {
  const { operator } = await signedIn();
  if (!operator.can("read:signing_keys")) {
    return <Restricted scope="read:signing_keys" what="the keys" />;
  }
  const [listed, counts] = await Promise.all([encryptionKeys(), keyCounts()]);
  const now = renderedAt();
  const keys = listed.kind === "listed" ? listed.keys : [];
  const active = keys.find((key) => key.status === "active") ?? null;
  const next = keys.find((key) => key.status === "next") ?? null;
  const canRotate = operator.can("create:signing_keys") && keys.length > 0;

  return (
    <KeysFrame counts={counts}>
      {active !== null && next === null ? (
        <Notice
          tone="attention"
          title="There is no next encryption key"
          action={
            operator.can("create:signing_keys") ? (
              <ConsequenceButton
                label="Prepare next key…"
                {...prepareNextEncryptionDialog()}
                action={prepareNextEncryptionKey}
              />
            ) : undefined
          }
        >
          Rotating now switches applications to a key they have not seen. Prepare one first: it is published from now
          on, and the next rotation makes it active.
        </Notice>
      ) : null}
      <Card
        title="Encryption keys"
        description="Applications may encrypt their signed requests to these keys, so that only Clavia reads them. Published in the key set beside the signing keys, and rotated on their own schedule."
        flush
        footer={
          canRotate ? (
            <ConsequenceButton
              label="Rotate encryption key…"
              size="md"
              {...rotateEncryptionDialog({ active, next, now })}
              action={rotateEncryptionKey}
            />
          ) : undefined
        }
      >
        {listed.kind === "elsewhere" ? (
          <EmptyState title="The encryption keys are kept elsewhere">
            {listed.message ||
              "A key management service holds them, named by the server's CLAVIA_ENCRYPTION_KEY_REF setting."}{" "}
            Rotating them is done there, by moving the key references in the server&apos;s settings.
          </EmptyState>
        ) : keys.length === 0 ? (
          <EmptyState title="No encryption key yet">
            Applications cannot encrypt their requests until there is one. Run{" "}
            <code className="cl-word">bin/clavia encryption-keys:generate</code> on the server to make the first, with a
            next key beside it.
          </EmptyState>
        ) : (
          <EncryptionKeysTable keys={keys} />
        )}
      </Card>
    </KeysFrame>
  );
}

function EncryptionKeysTable({ keys }: { keys: readonly EncryptionKey[] }) {
  return (
    <div className="cl-table-wrap">
      <table className="cl-table cl-keys-table">
        <caption className="cl-sr-only">Encryption keys: the next key, the active key, then the retired ones</caption>
        <thead>
          <tr>
            <th scope="col">Key ID</th>
            <th scope="col">Algorithm</th>
            <th scope="col">State</th>
            <th scope="col">Opens requests until</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((key) => (
            <tr key={key.kid}>
              <td>
                <Identifier value={key.kid} shown={shortKid(key.kid)} name={`key ID ${shortKid(key.kid)}`} />
              </td>
              <td className="cl-nowrap">
                {key.algorithm} · {key.bits}
              </td>
              <td>
                {key.status === "next" ? (
                  <StatusChip state="recommended">{encryptionState(key)}</StatusChip>
                ) : key.status === "active" ? (
                  <StatusChip state="in-place">{encryptionState(key)}</StatusChip>
                ) : (
                  <Badge>{encryptionState(key)}</Badge>
                )}
              </td>
              <td>
                {key.decrypts_until === null ? (
                  <>
                    <span aria-hidden="true">—</span>
                    <span className="cl-sr-only">For as long as it is in use</span>
                  </>
                ) : (
                  formatDate(key.decrypts_until)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
