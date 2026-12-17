import type { Metadata, Route } from "next";
import Link from "next/link";

import { Restricted } from "@/components/app/restricted";
import { Button, Card, EmptyState } from "@/components/clavia";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { userById } from "../data";
import { callName } from "../words";

export const metadata: Metadata = { title: "Organizations" };

/**
 * The organizations the person belongs to, by name: each opens its page, and their roles within it the member's page
 * there. Joining and leaving one is done from the organization's Members tab.
 */
export default async function UserOrganizationsPage({ params }: { params: Promise<{ userId: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:organizations")) {
    return <Restricted scope="read:organizations" what="organizations" />;
  }
  const { userId } = await params;
  const [user, organizations] = await Promise.all([userById(userId), find(api.users.organizations(userId))]);
  const name = callName(user);
  const roles = operator.can("read:roles");

  return (
    <Card
      title="Organizations"
      description={`The organizations ${name} belongs to. A request naming one of them is answered for them; one naming another is not.`}
      flush
    >
      {organizations.length === 0 ? (
        <EmptyState title="In no organization">
          {`${name} belongs to no organization. Add them from an organization's Members tab.`}
        </EmptyState>
      ) : (
        <div className="cl-table-wrap">
          <table className="cl-table">
            <caption className="cl-sr-only">The organizations {name} belongs to</caption>
            <thead>
              <tr>
                <th scope="col">Organization</th>
                {roles ? (
                  <th scope="col">
                    <span className="cl-sr-only">Actions</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {organizations.map((organization) => (
                <tr key={organization.id}>
                  <td>
                    <Link href={`/organizations/${organization.id}` as Route}>
                      {organization.display_name}
                      <span className="cl-sub cl-mono">{organization.name}</span>
                    </Link>
                  </td>
                  {roles ? (
                    <td className="cl-row-actions">
                      <Button
                        size="sm"
                        variant="quiet"
                        href={`/organizations/${organization.id}/members/${user.id}` as Route}
                        aria-label={`${name}'s roles in ${organization.display_name}`}
                      >
                        Roles
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
