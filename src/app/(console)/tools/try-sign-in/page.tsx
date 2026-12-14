import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";

import { Restricted } from "@/components/app/restricted";
import { Button, Card, EmptyState, Notice } from "@/components/clavia";
import { AuthorizationRequestBuilder } from "@/components/tools/authorization-request-builder";
import { provider, requestApis, requestClients } from "@/core/authorization-request";
import type { Client } from "@/core/management/schemas";
import { discovery } from "@/server/discovery";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

export const metadata: Metadata = { title: "Try a sign-in" };

/** As many as a select is worth scrolling: past that, an operator searches the Applications page instead. */
const MOST = 100;

export default async function AuthorizationRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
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
  // An application's "Try a sign-in" names it (`?client=`): it is chosen first, read on its own when it is not among
  // the ones listed.
  const { client: asked } = await searchParams;
  const named =
    asked !== undefined && !clients.items.some((client) => client.client_id === asked)
      ? await namedClient(asked)
      : null;
  const usable = requestClients(named === null ? clients.items : [named, ...clients.items]);

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Try a sign-in</h1>
          <p className="cl-head-desc">
            Build the request an application sends to sign someone in, open it, then redeem the code it brings back. Use
            it to check an application’s settings end to end.
          </p>
        </div>
      </div>
      {clavia === null ? (
        <Notice tone="danger" title="Clavia’s discovery document could not be read">
          The request needs Clavia’s endpoints, which it names. Reload to try again.
        </Notice>
      ) : usable.length === 0 ? (
        <Card>
          <EmptyState
            title="No application signs people in"
            action={
              operator.can("create:clients") ? (
                <Button href="/applications/new">Create an application</Button>
              ) : undefined
            }
          >
            A sign-in is asked for by an application with the authorization code flow and a redirect URI.
          </EmptyState>
        </Card>
      ) : (
        <>
          {clients.total > clients.items.length ? (
            <p className="cl-text cl-muted">{`The first ${MOST} of ${clients.total} applications are listed.`}</p>
          ) : null}
          <AuthorizationRequestBuilder
            provider={clavia}
            clients={usable}
            apis={apis === null ? null : requestApis(apis.items)}
            initialClientId={asked}
          />
        </>
      )}
    </>
  );
}

/** The application the address names, or null when there is none such: the tool then starts from the first one. */
async function namedClient(clientId: string): Promise<Client | null> {
  const { api } = await signedIn();
  try {
    return await api.clients.get(clientId);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
