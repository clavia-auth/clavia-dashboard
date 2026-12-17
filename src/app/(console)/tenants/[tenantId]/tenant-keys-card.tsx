import { Badge, Card, Identifier } from "@/components/clavia";
import type { Operator } from "@/core/operator";
import { atProvider, KEY_KINDS, providerAvailable, type Providers, USAGE_LABELS } from "@/core/tenant-keys";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { samlKeys, signingKeys } from "../../keys/data";
import { setTenantKeys } from "../actions";
import { KeyReferencesDialog } from "./key-references-dialog";

/**
 * Whether this instance keeps each backend's keys at a provider: the system tenant's own key lists say so, Clavia
 * answering `409` for those a provider holds. Unknown without `read:signing_keys`, which reading them needs.
 */
async function providers(operator: Operator): Promise<Providers> {
  if (!operator.can("read:signing_keys")) return { signing: undefined, saml: undefined };
  const [signing, saml] = await Promise.all([signingKeys(), samlKeys()]);

  return { signing: signing.kind === "elsewhere", saml: saml.kind === "elsewhere" };
}

/**
 * A tenant's keys at the instance's key management service, kind by kind: where each is kept, the references named for
 * it, and naming or changing them. A kind at the provider stays there, so moving one asks for it to be acknowledged.
 */
export async function TenantKeysCard({ tenantId, name }: { tenantId: string; name: string }) {
  const { operator, api } = await signedIn();
  const [keys, available] = await Promise.all([load(api.tenants.keys(tenantId)), providers(operator)]);
  const editable = operator.can("update:tenants");

  return (
    <Card
      title="Keys at the provider"
      description={`Which of ${name}'s keys this instance's key management service keeps, named here by their references. The others are ${name}'s own, sealed in Clavia's database.`}
      flush
    >
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Where {name}&apos;s keys are kept</caption>
          <thead>
            <tr>
              <th scope="col">Keys</th>
              <th scope="col">Kept</th>
              <th scope="col">References</th>
              {editable ? (
                <th scope="col">
                  <span className="cl-sr-only">Actions</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {KEY_KINDS.map((kind) => {
              const there = atProvider(keys, kind);
              const possible = providerAvailable(kind, available);

              return (
                <tr key={kind.kind}>
                  <td>
                    {kind.label}
                    <span className="cl-sub">{kind.what}</span>
                  </td>
                  <td>{there ? <Badge>At the provider</Badge> : <Badge outline>In Clavia&apos;s database</Badge>}</td>
                  <td>
                    {there ? (
                      <div className="cl-stack">
                        {kind.usages.map((usage) => {
                          const references = keys[usage]!;
                          const rest = [
                            references.next === null ? "No next key" : "A next key",
                            references.retired.length === 0 ? null : `${references.retired.length} retired`,
                          ].filter((part) => part !== null);
                          return (
                            <div key={usage}>
                              {kind.usages.length > 1 ? <span className="cl-sub">{USAGE_LABELS[usage]}</span> : null}
                              <Identifier value={references.active} name={`the ${USAGE_LABELS[usage]}'s reference`} />
                              <span className="cl-sub">{rest.join(" · ")}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : possible === false ? (
                      <span className="cl-sub">
                        This instance keeps no {kind.noun} at a provider: its backend is Clavia&apos;s database.
                      </span>
                    ) : (
                      <span className="cl-sub">None named.</span>
                    )}
                  </td>
                  {editable ? (
                    <td className="cl-row-actions">
                      {possible !== false ? (
                        <KeyReferencesDialog
                          kind={kind}
                          tenantName={name}
                          current={Object.fromEntries(kind.usages.map((usage) => [usage, keys[usage]]))}
                          moving={!there}
                          action={setTenantKeys.bind(null, tenantId, kind.kind, !there)}
                        />
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
