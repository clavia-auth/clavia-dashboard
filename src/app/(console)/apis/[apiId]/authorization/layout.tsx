import type { Metadata } from "next";

import { Card, EmptyState, Identifier, StatusChip } from "@/components/clavia";

import { apiById } from "../data";
import { authorizationOf } from "./data";
import { AuthorizationViews } from "./views";
import { shortUlid } from "./words";

type Props = { params: Promise<{ apiId: string }>; children: React.ReactNode };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { apiId } = await params;
  const { name } = await apiById(apiId);

  return { title: { absolute: `Authorization · ${name}`, template: `%s · Authorization · ${name}` } };
}

/**
 * An API's fine-grained authorization: its four views as one segmented choice, with whether it is on and the API's
 * store beside them. A system API takes none.
 */
export default async function AuthorizationLayout({ params, children }: Props) {
  const { apiId } = await params;
  const resourceServer = await apiById(apiId);

  if (resourceServer.is_system) {
    return (
      <Card>
        <EmptyState title="A system API takes no fine-grained authorization">
          Its tokens are read by the server itself, which decides with roles alone.
        </EmptyState>
      </Card>
    );
  }
  const authorization = await authorizationOf(resourceServer.id);

  return (
    <>
      <div className="cl-views-bar">
        <AuthorizationViews base={`/apis/${resourceServer.id}/authorization`} />
        <div className="cl-views-state">
          {authorization?.enabled === true ? (
            <StatusChip state="in-place">On</StatusChip>
          ) : (
            <StatusChip state="recommended">Off</StatusChip>
          )}
          {/* Without a store the line says Off and no more: the view below says what that means (#243). */}
          {authorization === null ? null : (
            <Identifier
              value={authorization.store_id}
              shown={shortUlid(authorization.store_id)}
              label="Store"
              name="the store's ID"
            />
          )}
        </div>
      </div>
      {children}
    </>
  );
}
