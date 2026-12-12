"use client";

import { DownloadIcon, FileBadgeIcon } from "lucide-react";
import { useId } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { RelativeTime } from "@/components/app/relative-time";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { certificateFileName, certificatePem } from "@/core/certificate";

/**
 * A signing key's self-signed certificate, for a relying party configured with a certificate rather than the
 * JWKS: the PEM to copy or download, and the fingerprints such a relying party asks for. Only public material:
 * the certificate holds the key's public half, which the JWKS publishes anyway.
 *
 * Opened by its own button, or controlled with `open` from a row's menu, which unmounts as it closes.
 */
export function CertificateDialog({
  kid,
  certificate,
  sha1,
  sha256,
  validUntil,
  open,
  onOpenChange,
}: {
  kid: string;
  /** DER in base64, as the Management API gives it. */
  certificate: string;
  sha1: string;
  sha256: string;
  validUntil: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const pem = certificatePem(certificate);
  const pemLabel = useId();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open === undefined ? (
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" aria-label={`View the certificate of key ${kid}`}>
            <FileBadgeIcon aria-hidden /> Certificate
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Signing certificate</DialogTitle>
          <DialogDescription>
            Self-signed by key <code className="font-mono text-xs break-all">{kid}</code>, for relying parties that
            verify tokens with a certificate. Valid until <RelativeTime value={validUntil} />.
          </DialogDescription>
        </DialogHeader>
        <div className="min-w-0 space-y-4 text-sm">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground" id={pemLabel}>
                Certificate (PEM)
              </span>
              <span className="flex items-center gap-1">
                <CopyButton value={pem} label="Copy the certificate" />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Download the certificate"
                  onClick={() => download(pem, certificateFileName(kid))}
                >
                  <DownloadIcon aria-hidden />
                </Button>
              </span>
            </div>
            <pre
              role="region"
              aria-labelledby={pemLabel}
              tabIndex={0}
              className="max-h-64 overflow-auto rounded-md border bg-muted/50 px-3 py-2 font-mono text-xs leading-relaxed"
            >
              {pem}
            </pre>
          </div>
          <dl className="space-y-3">
            <Fingerprint label="SHA-1 fingerprint" value={sha1} />
            <Fingerprint label="SHA-256 fingerprint" value={sha256} />
          </dl>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Fingerprint({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2">
        <code className="min-w-0 flex-1 font-mono text-xs break-all">{value}</code>
        <CopyButton value={value} label={`Copy the ${label}`} />
      </dd>
    </div>
  );
}

/** Saves `pem` as a file, from the page: the certificate is already here, so nothing is fetched. */
function download(pem: string, name: string) {
  const url = URL.createObjectURL(new Blob([pem], { type: "application/x-pem-file" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
