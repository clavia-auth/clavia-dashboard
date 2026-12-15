"use client";

import { useId, useState } from "react";

import { Button, Identifier, Modal } from "@/components/clavia";
import { certificateFileName, certificatePem } from "@/core/certificate";
import { formatDate } from "@/core/connections";
import { shortKid } from "@/core/keys";

/**
 * A signing key's self-signed certificate, from its row, for a relying party configured with a certificate rather than
 * the key set: the PEM to copy or download, and the fingerprints such a relying party asks for. Only public material:
 * the certificate holds the key's public half, which the key set publishes anyway.
 */
export function CertificateButton({
  kid,
  certificate,
  sha1,
  sha256,
  validUntil,
}: {
  kid: string;
  /** DER in base64, as the Management API gives it. */
  certificate: string;
  sha1: string;
  sha256: string;
  validUntil: string;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  return (
    <>
      <Button
        size="sm"
        aria-label={`Certificate of key ${shortKid(kid)}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        Certificate
      </Button>
      <Modal open={open} onDismiss={() => setOpen(false)} labelledBy={titleId}>
        <CertificateContent
          titleId={titleId}
          kid={kid}
          pem={certificatePem(certificate)}
          sha1={sha1}
          sha256={sha256}
          validUntil={validUntil}
          onClose={() => setOpen(false)}
        />
      </Modal>
    </>
  );
}

/** The dialog's content, apart so it renders on its own in tests. */
export function CertificateContent({
  titleId,
  kid,
  pem,
  sha1,
  sha256,
  validUntil,
  onClose,
}: {
  titleId: string;
  kid: string;
  pem: string;
  sha1: string;
  sha256: string;
  validUntil: string;
  onClose: () => void;
}) {
  const pemId = useId();
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(pem);
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <div className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Signing certificate
        </h2>
        <p className="cl-dialog-intro">
          Self-signed by key {shortKid(kid)}, for relying parties that verify tokens with a certificate rather than the
          key set. Valid until {formatDate(validUntil)}.
        </p>
      </div>
      <div className="cl-dialog-body">
        <div className="cl-field">
          <div className="cl-pem-head">
            <span className="cl-field-label" id={pemId}>
              Certificate (PEM)
            </span>
            <span className="cl-pem-actions">
              <Button size="sm" onClick={copy}>
                {copied === "copied" ? "Copied" : "Copy"}
              </Button>
              <Button
                size="sm"
                aria-label="Download the certificate"
                onClick={() => download(pem, certificateFileName(kid))}
              >
                Download
              </Button>
            </span>
          </div>
          <pre role="region" aria-labelledby={pemId} tabIndex={0} className="cl-code cl-pem">
            {pem}
          </pre>
          <span role="status" className="cl-sr-only">
            {copied === "failed" ? "The clipboard is not available here: select the certificate and copy it." : ""}
          </span>
        </div>
        <dl className="cl-facts cl-facts-stacked">
          <dt>Key ID</dt>
          <dd>
            <Identifier value={kid} name="the key ID" />
          </dd>
          <dt>SHA-1 fingerprint</dt>
          <dd>
            <Identifier value={sha1} name="the SHA-1 fingerprint" />
          </dd>
          <dt>SHA-256 fingerprint</dt>
          <dd>
            <Identifier value={sha256} name="the SHA-256 fingerprint" />
          </dd>
        </dl>
      </div>
      <div className="cl-dialog-foot">
        <span />
        <div className="cl-dialog-actions">
          <Button onClick={onClose} data-autofocus>
            Close
          </Button>
        </div>
      </div>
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
