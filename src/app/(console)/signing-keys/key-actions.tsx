"use client";

import { FileBadgeIcon, MoreHorizontalIcon, ShieldXIcon } from "lucide-react";
import { useState } from "react";

import { ConfirmAction } from "@/components/app/confirm-action";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { revokeSigningKey } from "./actions";
import { CertificateDialog } from "./certificate-dialog";

type Certificate = { der: string; sha1: string; sha256: string; validUntil: string };

/**
 * What can be done with one key, from its row: view its certificate, and revoke it if it is retired. The dialogs
 * live outside the menu, which unmounts as it closes.
 */
export function KeyActions({
  kid,
  certificate,
  canRevoke,
}: {
  kid: string;
  certificate: Certificate | null;
  /** A retired key, and an operator holding `delete:signing_keys`. */
  canRevoke: boolean;
}) {
  const [dialog, setDialog] = useState<"certificate" | "revoke" | null>(null);
  if (certificate === null && !canRevoke) {
    return null;
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for key ${kid}`}>
            <MoreHorizontalIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {certificate !== null ? (
            <DropdownMenuItem onSelect={() => setDialog("certificate")}>
              <FileBadgeIcon aria-hidden /> View certificate
            </DropdownMenuItem>
          ) : null}
          {canRevoke ? (
            <>
              {certificate !== null ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem variant="destructive" onSelect={() => setDialog("revoke")}>
                <ShieldXIcon aria-hidden /> Revoke
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {certificate !== null ? (
        <CertificateDialog
          kid={kid}
          certificate={certificate.der}
          sha1={certificate.sha1}
          sha256={certificate.sha256}
          validUntil={certificate.validUntil}
          open={dialog === "certificate"}
          onOpenChange={(open) => setDialog(open ? "certificate" : null)}
        />
      ) : null}
      {canRevoke ? (
        <ConfirmAction
          open={dialog === "revoke"}
          onOpenChange={(open) => setDialog(open ? "revoke" : null)}
          title="Revoke this key?"
          description={
            <>
              Key <code className="font-mono text-xs break-all">{kid}</code> leaves the key set at once, and every JWT
              access token it signed stops working at Clavia straight away, and at relying parties within an hour, once
              their copy of the key set expires. It cannot be undone.
              <span className="mt-2 block">
                If you signed in before this key was retired and Clavia&apos;s Management API issues JWT access tokens,
                your own dashboard token may be among them: you will then be asked to sign in again.
              </span>
            </>
          }
          confirm="Revoke key"
          destructive
          typeToConfirm="revoke"
          action={revokeSigningKey.bind(null, kid)}
        />
      ) : null}
    </>
  );
}
