import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Card, Identifier, Notice, StatusChip } from "@/components/clavia";
import { certificateExpiry, nameIdFormat } from "@/core/connections";
import { signedIn } from "@/server/operator";

import { connectionByName, renderedAt } from "../data";
import { RefreshMetadataButton } from "./refresh-metadata-button";

export const metadata: Metadata = { title: "Identity provider" };

/**
 * A SAML sign-in method's identity provider: what its administrator enters to register this server, what its
 * metadata told Clavia (its certificates, with their stated expiry), and the attributes and options fixed when the
 * method was added.
 */
export default async function IdentityProviderPage({ params }: { params: Promise<{ name: string }> }) {
  const { operator } = await signedIn();
  const { name } = await params;
  const connection = await connectionByName(name);
  const saml = connection.saml;
  if (saml === null) {
    notFound();
  }
  const provider = connection.display_name;
  const sp = saml.service_provider;
  const now = renderedAt();

  return (
    <>
      <Card
        title={`Give these to ${provider}`}
        description={`${provider}'s administrator enters them to send assertions here. The metadata URL carries all three, with this server's certificates.`}
      >
        {sp.warning !== null ? (
          <Notice tone="attention" title="Limited until this server has a SAML key">
            {sp.warning}
          </Notice>
        ) : null}
        <dl className="cl-facts">
          <dt>Entity ID</dt>
          <dd>
            <Identifier value={sp.entity_id} />
          </dd>
          <dt>Assertion consumer service (HTTP-POST)</dt>
          <dd>
            <Identifier value={sp.acs_url} />
          </dd>
          <dt>Metadata URL</dt>
          <dd>
            <Identifier value={sp.metadata_url} />
          </dd>
        </dl>
      </Card>

      <Card
        title={`What ${provider} told us`}
        description={
          saml.metadata_url !== null
            ? `Read from its metadata when the sign-in method was added. Refresh it after ${provider} changes its certificate.`
            : "Read from the metadata document given when the sign-in method was added. A document is never refreshed: to change it, add the method again."
        }
        actions={
          saml.metadata_url !== null && operator.can("update:connections") ? (
            <RefreshMetadataButton name={connection.name} />
          ) : undefined
        }
      >
        <dl className="cl-facts">
          <dt>Entity ID</dt>
          <dd className="cl-mono">{saml.entity_id}</dd>
          <dt>Sign-on URL (HTTP-Redirect)</dt>
          <dd className="cl-mono">{saml.sso_url}</dd>
          <dt>Metadata</dt>
          <dd>
            {saml.metadata_url !== null ? <span className="cl-mono">{saml.metadata_url}</span> : "Given as a document"}
          </dd>
        </dl>
        <div className="cl-table-wrap">
          <table className="cl-table">
            <caption className="cl-sr-only">Signing certificates</caption>
            <thead>
              <tr>
                <th scope="col">Signing certificate (SHA-256)</th>
                <th scope="col">Expires</th>
              </tr>
            </thead>
            <tbody>
              {saml.certificates.map((certificate) => {
                const expiry = certificateExpiry(certificate.not_after, now);

                return (
                  <tr key={certificate.sha256}>
                    <td>
                      <Identifier value={certificate.sha256} />
                    </td>
                    <td className="cl-nowrap">
                      {expiry.kind === "unstated" ? (
                        <span className="cl-muted">Not stated</span>
                      ) : expiry.kind === "later" ? (
                        expiry.label
                      ) : (
                        <StatusChip state="attention">{expiry.label}</StatusChip>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="cl-card-desc">
          Assertions must be signed by one of these keys. They are pinned by key, so an expiry date is shown and never
          enforced.
        </p>
      </Card>

      <Card
        title="Attributes and options"
        description="Fixed when the sign-in method is added. To change one, add it again with the new values."
      >
        <dl className="cl-facts">
          <dt>Person&apos;s identifier</dt>
          <dd>
            <Attribute value={saml.subject_attribute} fallback={`The ${nameIdFormat(saml.name_id_format)} NameID`} />
          </dd>
          <dt>Email</dt>
          <dd>
            <Attribute value={saml.email_attribute} fallback="The NameID, when it is an address" />
          </dd>
          <dt>Name</dt>
          <dd>
            <Attribute value={saml.name_attribute} />
          </dd>
          <dt>Given name</dt>
          <dd>
            <Attribute value={saml.given_name_attribute} />
          </dd>
          <dt>Family name</dt>
          <dd>
            <Attribute value={saml.family_name_attribute} />
          </dd>
          <dt>Addresses</dt>
          <dd>
            {saml.email_trusted
              ? `Trusted: ${provider} verifies them`
              : "Not trusted: a new person's address is unconfirmed"}
          </dd>
          <dt>Requests</dt>
          <dd>{saml.sign_requests ? "Signed, when this server has a SAML key" : "Not signed"}</dd>
          <dt>Assertions</dt>
          <dd>{assertions(saml.require_encryption, saml.require_gcm)}</dd>
        </dl>
      </Card>
    </>
  );
}

function Attribute({ value, fallback = "Not mapped" }: { value: string | null; fallback?: string }) {
  return value !== null ? <span className="cl-mono">{value}</span> : <span className="cl-muted">{fallback}</span>;
}

/** What the method accepts of an assertion, as one phrase. */
function assertions(encrypted: boolean, gcm: boolean): string {
  const cipher = gcm ? "with AES-GCM" : "AES-CBC accepted";

  return encrypted ? `Must be encrypted, ${cipher}` : `Plain or encrypted, ${cipher}`;
}
