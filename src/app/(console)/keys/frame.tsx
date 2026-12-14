import type { Route } from "next";

import { PageTabs } from "@/components/app/page-tabs";

import type { KeyCounts } from "./data";

/**
 * The Keys page around each of its tabs: what the keys are for, the tab's own actions in the head (only the signing
 * keys have any there: rotating them is the page's main act), and the tabs with how many keys each holds
 * (`keyCounts()`), none where a key management service holds them.
 */
export function KeysFrame({
  counts,
  actions,
  children,
}: {
  counts: KeyCounts;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const tabs = [
    { label: "Signing keys", href: "/keys" as Route, count: counts.signing },
    { label: "Encryption keys", href: "/keys/encryption" as Route, count: counts.encryption },
    { label: "SAML keys", href: "/keys/saml" as Route, count: counts.saml },
  ];

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Keys</h1>
          <p className="cl-head-desc">
            The keys this server signs tokens with, opens encrypted requests with, and uses with SAML identity
            providers. Each goes next → active → retired; a private key never leaves its backend.
          </p>
        </div>
        {actions ? <div className="cl-head-actions">{actions}</div> : null}
      </div>
      <PageTabs items={tabs} label="Kinds of key" />
      <div className="flex flex-col gap-6">{children}</div>
    </>
  );
}
