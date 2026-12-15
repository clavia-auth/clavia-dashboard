import { Card } from "@/components/clavia";
import { modelLanguage } from "@/server/container";
import { signedIn } from "@/server/operator";

import { apiById } from "../data";
import { AuthorizationForm } from "./authorization-form";
import { authorizationOf, machineClients } from "./data";
import { StoreActions } from "./store-actions";

/** Where an API with no model starts: Clavia's people, and one type of the API's own. */
const STARTER = `model
  schema 1.1

type user

type document
  relations
    define owner: [user]
    define viewer: [user] or owner
`;

/**
 * The Model view: the model in OpenFGA's language, who asks for decisions, and whether a denial says why, saved
 * together and put in force; then switching it off or deleting the store, each through its confirmation.
 */
export default async function AuthorizationModelPage({ params }: { params: Promise<{ apiId: string }> }) {
  const { operator } = await signedIn();
  const { apiId } = await params;
  const [resourceServer, authorization] = await Promise.all([apiById(apiId), authorizationOf(apiId)]);
  const editable = operator.can("update:resource_servers");
  const clients = editable && operator.can("read:clients") ? await machineClients() : null;
  const written = authorization === null ? STARTER : modelLanguage().write(authorization.model);

  return (
    <>
      <AuthorizationForm
        version={authorization?.model_id ?? "none"}
        apiId={resourceServer.id}
        apiName={resourceServer.name}
        enabled={authorization?.enabled ?? false}
        model={written ?? ""}
        unwritable={written === null}
        speaking={authorization?.clients ?? []}
        denialReasons={authorization?.denial_reasons ?? false}
        clients={clients?.map((client) => ({ id: client.client_id, name: client.name })) ?? null}
        editable={editable}
      />
      {authorization !== null && editable ? (
        <Card
          title={authorization.enabled ? "Switch off or delete" : "Delete the store"}
          footer={<StoreActions apiId={resourceServer.id} name={resourceServer.name} enabled={authorization.enabled} />}
        >
          <dl className="cl-facts">
            {authorization.enabled ? (
              <>
                <dt>Switch off</dt>
                <dd>
                  Applications are refused every decision until you switch it on again. The model and relationships
                  stay.
                </dd>
              </>
            ) : null}
            <dt>Delete the store</dt>
            <dd>Every relationship the API wrote is deleted, with every version of the model. Cannot be undone.</dd>
          </dl>
        </Card>
      ) : null}
    </>
  );
}
