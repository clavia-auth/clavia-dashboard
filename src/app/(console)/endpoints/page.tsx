import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Fragment } from "react";

import { Badge, Card, Identifier, Notice } from "@/components/clavia";
import { authorizationApiAudience, endpointsOverview, type Spec } from "@/core/endpoints";
import { discovery } from "@/server/discovery";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";
import { site } from "@/server/site";

export const metadata: Metadata = { title: "Endpoints" };

/**
 * What an application or an API needs to work with Clavia, ready to copy: the issuer and its discovery document first,
 * then every endpoint the document publishes, what Clavia serves on the Management API's host, and what it supports.
 */
export default async function EndpointsPage() {
  const settings = await site();
  const [published, authorizationApi] = await Promise.all([
    discovery(),
    authorizationApiRegistered(settings.managementApi),
  ]);
  const overview = endpointsOverview(settings, published, authorizationApi);
  const [start, ...tables] = overview.groups;

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Endpoints</h1>
          <p className="cl-head-desc">
            What an application or an API needs to work with Clavia, ready to copy. Most libraries need only the issuer.
          </p>
        </div>
      </div>
      {overview.discovered ? null : (
        <Notice tone="danger" title="Clavia’s discovery document could not be read">
          Only the addresses that follow from this dashboard’s settings are listed. Reload to try again.
        </Notice>
      )}
      {start === undefined ? null : (
        <Card title={start.title} description={start.description}>
          <dl className="cl-facts">
            {start.endpoints.map((endpoint) => (
              <Fragment key={endpoint.name}>
                <dt>{endpoint.name}</dt>
                <dd>
                  <Identifier value={endpoint.url} name={`the ${endpoint.name.toLowerCase()} address`} />
                </dd>
              </Fragment>
            ))}
          </dl>
        </Card>
      )}
      {tables
        .filter((group) => group.endpoints.length > 0)
        .map((group) => (
          <Card key={group.title} title={group.title} description={group.description} flush>
            <div className="cl-table-wrap">
              <table className="cl-table cl-endpoints-table">
                <thead>
                  <tr>
                    <th scope="col">Endpoint</th>
                    <th scope="col">Address</th>
                    <th scope="col">Specification</th>
                  </tr>
                </thead>
                <tbody>
                  {group.endpoints.map((endpoint) => (
                    <tr key={endpoint.name}>
                      <td>{endpoint.name}</td>
                      <td>
                        <Identifier value={endpoint.url} name={`the ${endpoint.name} address`} />
                      </td>
                      <td>
                        <Specs specs={endpoint.specs} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      {overview.capabilities.length === 0 ? null : (
        <Card title="What Clavia supports" description="As its discovery document states it.">
          <dl className="cl-facts">
            {overview.capabilities.map((capability) => (
              <Fragment key={capability.name}>
                <dt>{capability.name}</dt>
                <dd className="cl-badges">
                  {capability.values.map((value) => (
                    <Badge key={value} mono>
                      {value}
                    </Badge>
                  ))}
                </dd>
              </Fragment>
            ))}
          </dl>
        </Card>
      )}
    </>
  );
}

/** Each specification by its name, linked where it is published. */
function Specs({ specs }: { specs: readonly Spec[] }) {
  return (
    <span className="cl-specs">
      {specs.map((spec) =>
        spec.url === null ? (
          <span key={spec.label}>{spec.label}</span>
        ) : (
          <a key={spec.label} href={spec.url} target="_blank" rel="noreferrer">
            {spec.label}
            <span className="cl-sr-only"> (opens in a new tab)</span>
          </a>
        ),
      )}
    </span>
  );
}

/**
 * Whether Clavia registered its Authorization API, which it does only while fine-grained authorization is on: its
 * audience among the APIs, read with the operator's own scope. Without the scope, or without an answer, the address
 * is left out rather than guessed.
 */
async function authorizationApiRegistered(managementApi: URL): Promise<boolean> {
  const { operator, api } = await signedIn();
  if (!operator.can("read:resource_servers")) return false;
  const audience = authorizationApiAudience(managementApi);
  try {
    const { items } = await load(api.resourceServers.list({ search: audience, perPage: 100 }));
    return items.some((item) => item.identifier === audience);
  } catch (error) {
    unstable_rethrow(error);
    return false;
  }
}
