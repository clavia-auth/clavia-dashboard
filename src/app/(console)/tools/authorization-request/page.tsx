import { CircleSlashIcon, GlobeIcon } from "lucide-react";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Restricted } from "@/components/app/restricted";
import { AuthorizationRequestBuilder } from "@/components/tools/authorization-request-builder";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { provider, requestApis, requestClients } from "@/core/authorization-request";
import type { ProviderMetadata } from "@/core/endpoints";
import { providerMetadata } from "@/server/container";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

export const metadata: Metadata = { title: "Authorization request" };

/** As many as a select is worth scrolling: past that, an operator searches the Applications page instead. */
const MOST = 100;

export default async function AuthorizationRequestPage() {
  const { operator, api } = await signedIn();
  if (!operator.can("read:clients")) {
    return <Restricted scope="read:clients" what="applications" />;
  }
  const readsApis = operator.can("read:resource_servers");
  const [clients, apis, published] = await Promise.all([
    load(api.clients.list({ perPage: MOST })),
    readsApis ? load(api.resourceServers.list({ perPage: MOST })) : null,
    discovery(),
  ]);
  const clavia = published === null ? null : provider(published);
  const usable = requestClients(clients.items);

  return (
    <>
      <PageHeader
        title="Authorization request"
        description="Build the request an application sends Clavia to sign someone in and get a token for an API, from the applications and APIs registered here. Then redeem the code it brings back."
      />
      {clavia === null ? (
        <Alert variant="destructive">
          <GlobeIcon aria-hidden />
          <AlertTitle>Clavia’s discovery document could not be read</AlertTitle>
          <AlertDescription>
            The request needs Clavia’s endpoints, which it names. Reload to try again.
          </AlertDescription>
        </Alert>
      ) : usable.length === 0 ? (
        <EmptyState
          icon={CircleSlashIcon}
          title="No application signs people in"
          description="An authorization request is sent by an application with the authorization code flow and a redirect URI. Register one on the Applications page."
        />
      ) : (
        <>
          {clients.total > clients.items.length ? (
            <p className="text-sm text-muted-foreground">
              The first {MOST} of {clients.total} applications are listed.
            </p>
          ) : null}
          <AuthorizationRequestBuilder
            provider={clavia}
            clients={usable}
            apis={apis === null ? null : requestApis(apis.items)}
          />
        </>
      )}
    </>
  );
}

async function discovery(): Promise<ProviderMetadata | null> {
  try {
    return await providerMetadata();
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
