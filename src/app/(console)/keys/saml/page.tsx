import type { Metadata } from "next";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { Restricted } from "@/components/app/restricted";
import { Badge, Card, EmptyState, Identifier, StatusChip } from "@/components/clavia";
import { formatDate } from "@/core/connections";
import { fingerprint, shortFingerprint } from "@/core/keys";
import type { SamlKey } from "@/core/management/schemas";
import { signedIn } from "@/server/operator";

import { rotateSamlKeys } from "../actions";
import { keyCounts, samlKeys } from "../data";
import { KeysFrame } from "../frame";
import { rotateSamlDialog, samlPlace, samlUse } from "../words";

export const metadata: Metadata = { title: "SAML keys" };

/**
 * The SAML keys tab: this server's keys as a SAML service provider, shown by their certificates (identity providers
 * pin those), each pair's place in its rollover, and the rollover's next step.
 */
export default async function SamlKeysPage() {
  const { operator } = await signedIn();
  if (!operator.can("read:signing_keys")) {
    return <Restricted scope="read:signing_keys" what="the keys" />;
  }
  const [listed, counts] = await Promise.all([samlKeys(), keyCounts()]);
  const keys = listed.kind === "listed" ? listed.keys : null;

  return (
    <KeysFrame counts={counts}>
      <Card
        title="SAML keys"
        description="Sign the requests sent to SAML identity providers and open the assertions they encrypt. Providers read them from each SAML sign-in method's metadata."
        flush
        footer={
          keys !== null && operator.can("create:signing_keys") ? (
            <ConsequenceButton
              label={keys.length === 0 ? "Generate SAML keys…" : "Rotate SAML keys…"}
              size="md"
              {...rotateSamlDialog(keys)}
              action={rotateSamlKeys}
            />
          ) : undefined
        }
      >
        {listed.kind === "elsewhere" ? (
          <EmptyState title="The SAML keys are kept elsewhere">{listed.message}</EmptyState>
        ) : listed.keys.length === 0 ? (
          <EmptyState title="No SAML key yet">
            Without them, requests to identity providers go unsigned and no assertion can be encrypted to this server.
            Generate them here, or with <code className="cl-word">bin/clavia saml-keys:generate</code> on the server.
          </EmptyState>
        ) : (
          <SamlKeysTable keys={listed.keys} />
        )}
      </Card>
    </KeysFrame>
  );
}

function SamlKeysTable({ keys }: { keys: readonly SamlKey[] }) {
  return (
    <div className="cl-table-wrap">
      <table className="cl-table cl-keys-table">
        <caption className="cl-sr-only">SAML keys, by their certificates</caption>
        <thead>
          <tr>
            <th scope="col">Certificate (SHA-256)</th>
            <th scope="col">Use</th>
            <th scope="col">Place</th>
            <th scope="col">Certificate expires</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((key) => (
            <tr key={key.kid}>
              <td>
                <Identifier
                  value={fingerprint(key.certificate_sha256)}
                  shown={shortFingerprint(key.certificate_sha256)}
                  name={`the fingerprint of the certificate that ${samlUse(key).toLowerCase()}`}
                />
              </td>
              <td>{samlUse(key)}</td>
              <td>
                {key.status === "current" ? (
                  <StatusChip state="in-place">{samlPlace(key)}</StatusChip>
                ) : key.status === "next" ? (
                  <StatusChip state="recommended">{samlPlace(key)}</StatusChip>
                ) : (
                  <Badge>{samlPlace(key)}</Badge>
                )}
              </td>
              <td>{formatDate(key.valid_until)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
