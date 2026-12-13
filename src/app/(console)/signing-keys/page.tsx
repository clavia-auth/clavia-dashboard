import { InfoIcon, KeyRoundIcon, LockKeyholeIcon } from "lucide-react";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";

import { CopyButton } from "@/components/app/copy-button";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { RelativeTime } from "@/components/app/relative-time";
import { Restricted } from "@/components/app/restricted";
import { ActiveBadge } from "@/components/app/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EncryptionKey, SamlKey, SigningKey } from "@/core/management/schemas";
import { isManagementError } from "@/core/management/errors";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { KeyActions } from "./key-actions";
import { PrepareNextEncryptionKey } from "./prepare-next-encryption-key";
import { PrepareNextKey } from "./prepare-next-key";
import { RotateAndRevoke } from "./rotate-and-revoke";
import { RotateEncryptionKey } from "./rotate-encryption-key";
import { RotateKey } from "./rotate-key";
import { RotateSamlKeys } from "./rotate-saml-keys";

export const metadata: Metadata = { title: "Signing keys" };

export default async function SigningKeysPage() {
  const { operator, api } = await signedIn();
  if (!operator.can("read:signing_keys")) {
    return <Restricted scope="read:signing_keys" what="signing keys" />;
  }

  let keys: SigningKey[] | null = null;
  let elsewhere = "";
  try {
    keys = await load(api.signingKeys.list());
  } catch (error) {
    unstable_rethrow(error);
    if (!isManagementError(error, "conflict")) {
      throw error;
    }
    // The keys live at another provider and are rotated there: nothing to show or do here.
    elsewhere = error.message;
  }

  const canRotate = keys !== null && operator.can("create:signing_keys");
  // Rotate and revoke makes a key as a rotation does, and revokes as revoking does: it needs both.
  const canRevoke = keys !== null && operator.can("delete:signing_keys");
  const next = keys?.find((key) => key.status === "next") ?? null;
  const active = keys?.some((key) => key.status === "active") ?? false;

  return (
    <>
      <PageHeader
        title="Signing keys"
        description="The keys ID tokens, logout tokens and JWT access tokens are signed with. Each goes next, active, retired: the next key is published before it signs, so relying parties that pin keys can add it, and a rotation promotes it. Applications and APIs verify tokens with the public keys Clavia publishes; a private key never leaves its backend."
        actions={
          canRotate ? (
            <>
              <RotateKey next={next === null ? null : { kid: next.kid, createdAt: next.created_at }} />
              {canRevoke && active ? <RotateAndRevoke /> : null}
            </>
          ) : undefined
        }
      />
      {canRotate && active && next === null ? (
        <Alert>
          <InfoIcon aria-hidden />
          <AlertTitle>No next key</AlertTitle>
          <AlertDescription>
            <p>
              Rotating now switches to a fresh key at once, which relying parties that pin keys do not have yet. Prepare
              a next key first: it is published from now on, and the next rotation promotes it.
            </p>
            <PrepareNextKey />
          </AlertDescription>
        </Alert>
      ) : null}
      <Card className="gap-0 py-0">
        {keys === null ? (
          <EmptyState icon={LockKeyholeIcon} title="Keys are kept elsewhere" description={elsewhere} />
        ) : keys.length === 0 ? (
          <EmptyState
            icon={KeyRoundIcon}
            title="No signing key yet"
            description="Clavia makes one the first time it needs to sign."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Key id</TableHead>
                <TableHead>Algorithm</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Stopped signing</TableHead>
                <TableHead>Leaves the key set</TableHead>
                <TableHead className="pr-4">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.map((key) => (
                <TableRow key={key.kid}>
                  <TableCell className="pl-4">
                    <span className="flex items-center gap-1">
                      <code className="font-mono text-xs break-all">{key.kid}</code>
                      <CopyButton value={key.kid} label={`Copy key id ${key.kid}`} />
                    </span>
                  </TableCell>
                  <TableCell>{key.algorithm}</TableCell>
                  <TableCell>
                    <KeyState status={key.status} published={key.published} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <RelativeTime value={key.created_at} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {key.status === "revoked" && key.revoked_at !== null ? (
                      <RelativeTime value={key.revoked_at} />
                    ) : key.retired_at === null ? (
                      "—"
                    ) : (
                      <RelativeTime value={key.retired_at} />
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {key.published_until === null ? "—" : <RelativeTime value={key.published_until} />}
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <KeyActions
                      kid={key.kid}
                      certificate={
                        key.certificate === null ||
                        key.certificate_sha1 === null ||
                        key.certificate_sha256 === null ||
                        key.certificate_valid_until === null
                          ? null
                          : {
                              der: key.certificate,
                              sha1: key.certificate_sha1,
                              sha256: key.certificate_sha256,
                              validUntil: key.certificate_valid_until,
                            }
                      }
                      canRevoke={canRevoke && key.status === "retired"}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      <EncryptionKeys canRotate={operator.can("create:signing_keys")} />
      <SamlKeys canRotate={operator.can("create:signing_keys")} />
    </>
  );
}

/** A key's place in the rotation, as an operator reads it. */
function KeyState({ status, published }: { status: SigningKey["status"]; published: boolean }) {
  switch (status) {
    case "next":
      return <Badge variant="outline">Next, signs nothing yet</Badge>;
    case "active":
      return <ActiveBadge active />;
    case "retired":
      return <Badge variant="secondary">{published ? "Retired, still published" : "Retired"}</Badge>;
    case "revoked":
      return <Badge variant="destructive">Revoked</Badge>;
  }
}

const ENCRYPTION_STATUS = {
  next: "Next, published",
  active: "Active, clients encrypt to it",
  retired: "Retired",
} as const;

/**
 * The keys clients encrypt their authorization requests to (Clavia 0.13.0, RFC 9101 §6.1), beside the signing keys and
 * rotated apart from them: each key's place, whether it is in the key set, and until when a retired one still decrypts.
 * Never key material.
 */
async function EncryptionKeys({ canRotate }: { canRotate: boolean }) {
  const { api } = await signedIn();
  let keys: EncryptionKey[] | null = null;
  let elsewhere = "";
  try {
    keys = await load(api.encryptionKeys.list());
  } catch (error) {
    unstable_rethrow(error);
    if (!isManagementError(error, "conflict")) {
      throw error;
    }
    // A KMS holds them, named by the server's settings (CLAVIA_ENCRYPTION_KEY_REF): nothing to do here.
    elsewhere = error.message;
  }
  const next = keys?.find((key) => key.status === "next") ?? null;
  const active = keys?.some((key) => key.status === "active") ?? false;

  return (
    <>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">Encryption keys</h2>
          <p className="text-sm text-muted-foreground">
            The keys applications encrypt their authorization requests to, so that only Clavia reads them. Published in
            the key set beside the signing keys, and rotated apart from them; a retired key still decrypts for a while.
            The private half never leaves its backend.
          </p>
        </div>
        {keys !== null && keys.length > 0 && canRotate ? (
          <RotateEncryptionKey next={next === null ? null : { kid: next.kid, createdAt: next.created_at }} />
        ) : null}
      </div>
      {canRotate && active && next === null ? (
        <Alert>
          <InfoIcon aria-hidden />
          <AlertTitle>No next encryption key</AlertTitle>
          <AlertDescription>
            <p>
              Rotating now switches to a fresh key at once. Prepare a next key first: it is published from now on, and
              the next rotation makes it active.
            </p>
            <PrepareNextEncryptionKey />
          </AlertDescription>
        </Alert>
      ) : null}
      <Card className="gap-0 py-0">
        {keys === null ? (
          <EmptyState
            icon={LockKeyholeIcon}
            title="Encryption keys are kept elsewhere"
            description={elsewhere || "A KMS holds them: CLAVIA_ENCRYPTION_KEY_REF names the key there."}
          />
        ) : keys.length === 0 ? (
          <EmptyState
            icon={KeyRoundIcon}
            title="No encryption key yet"
            description="Applications cannot encrypt their requests until there is one. Run `bin/clavia encryption-keys:generate` on the server to make the first."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Key id</TableHead>
                <TableHead>Algorithm</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="pr-4">Decrypts until</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.map((key) => (
                <TableRow key={key.kid}>
                  <TableCell className="pl-4">
                    <span className="flex items-center gap-1">
                      <code className="font-mono text-xs break-all">{key.kid}</code>
                      <CopyButton value={key.kid} label={`Copy key id ${key.kid}`} />
                    </span>
                  </TableCell>
                  <TableCell>
                    {key.algorithm} <span className="text-muted-foreground">({key.bits} bits)</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={key.status === "next" ? "outline" : "secondary"}>
                      {key.status === "retired" && !key.decrypts
                        ? "Retired, no longer decrypts"
                        : ENCRYPTION_STATUS[key.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <RelativeTime value={key.created_at} />
                  </TableCell>
                  <TableCell className="pr-4 text-muted-foreground">
                    {key.decrypts_until === null ? "—" : <RelativeTime value={key.decrypts_until} />}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}

const SAML_STATUS = { current: "Current", next: "Next, not used yet", retired: "Retired" } as const;

/**
 * This server's keys as a SAML service provider, beside the token keys: the certificates identity
 * providers pin, and each pair's place in the rotation. Never key material.
 */
async function SamlKeys({ canRotate }: { canRotate: boolean }) {
  const { api } = await signedIn();
  let keys: SamlKey[] | null = null;
  let elsewhere = "";
  try {
    keys = await load(api.samlKeys.list());
  } catch (error) {
    unstable_rethrow(error);
    if (!isManagementError(error, "conflict")) {
      throw error;
    }
    elsewhere = error.message;
  }

  return (
    <>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">SAML keys</h2>
          <p className="text-sm text-muted-foreground">
            This server&apos;s keys as a SAML service provider: one signs its requests, one receives the assertions
            identity providers encrypt. Each is published as a self-signed certificate in the metadata an identity
            provider reads; the private half never leaves its backend.
          </p>
        </div>
        {keys !== null && canRotate ? <RotateSamlKeys first={keys.length === 0} /> : null}
      </div>
      <Card className="gap-0 py-0">
        {keys === null ? (
          <EmptyState icon={LockKeyholeIcon} title="SAML keys are kept elsewhere" description={elsewhere} />
        ) : keys.length === 0 ? (
          <EmptyState
            icon={KeyRoundIcon}
            title="No SAML key yet"
            description="Without one, requests to identity providers are unsigned and assertions cannot be encrypted."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Certificate (SHA-256)</TableHead>
                <TableHead>Use</TableHead>
                <TableHead>Place</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="pr-4">Certificate expires</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.map((key) => (
                <TableRow key={key.kid}>
                  <TableCell className="pl-4">
                    <span className="flex items-center gap-1">
                      <code className="font-mono text-xs break-all">{key.certificate_sha256}</code>
                      <CopyButton value={key.certificate_sha256} label="Copy the fingerprint" />
                    </span>
                  </TableCell>
                  <TableCell>{key.usage === "signing" ? "Signs requests" : "Receives encrypted assertions"}</TableCell>
                  <TableCell>
                    <Badge variant={key.status === "current" ? "secondary" : "outline"}>
                      {SAML_STATUS[key.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <RelativeTime value={key.created_at} />
                  </TableCell>
                  <TableCell className="pr-4 text-muted-foreground">
                    <RelativeTime value={key.valid_until} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
