import type { Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { Notice } from "@/components/clavia";
import { config } from "@/server/config";
import { signedIn } from "@/server/operator";

import { applicationById } from "./data";
import { SettingsForm } from "./settings-form";

/**
 * The Settings tab: how the application came in when it registered itself, what a machine may call, then its settings
 * in one form saved through the change bar.
 */
export default async function ApplicationSettingsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { operator } = await signedIn();
  const { clientId } = await params;
  const client = await applicationById(clientId);
  const { registration } = client;

  return (
    <>
      {registration !== null ? (
        <Notice
          tone={registration.access === "open" ? "attention" : "info"}
          title={registration.access === "open" ? "Unvetted" : "Registered itself, with an access token"}
        >
          It registered at the registration endpoint (RFC 7591) <RelativeTime value={registration.registered_at} />,{" "}
          {registration.access === "open" ? (
            "with no initial access token, so nobody has checked it. It reaches only the APIs that accept unvetted applications, and its consent screen warns people."
          ) : registration.initial_access_token_id === null ? (
            "with an initial access token that no longer exists."
          ) : (
            <>
              with the initial access token <code className="cl-word">{registration.initial_access_token_id}</code>
              {operator.can("read:initial_access_tokens") ? (
                <>
                  , listed under <Link href="/initial-access-tokens">Self-registration</Link>
                </>
              ) : null}
              .
            </>
          )}{" "}
          It is third-party, and never reaches a system API.
        </Notice>
      ) : null}
      {client.grant_types.includes("client_credentials") ? (
        <Notice title="What it may call as itself">
          Its grant on each API
          {operator.can("read:client_grants") ? (
            <>
              , on its <Link href={`/applications/${encodeURIComponent(client.client_id)}/apis` as Route}>APIs</Link>{" "}
              tab
            </>
          ) : null}
          . The server&apos;s own APIs are granted at the shell:{" "}
          <code className="cl-word">clavia clients:grant {client.client_id} --audience &lt;audience&gt;</code>.
        </Notice>
      ) : null}
      <SettingsForm
        client={client}
        editable={operator.can("update:clients")}
        dashboard={client.client_id === config().clientId}
      />
    </>
  );
}
