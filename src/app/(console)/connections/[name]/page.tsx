import type { Route } from "next";
import Link from "next/link";

import { Card, EmptyState } from "@/components/clavia";
import { signedIn } from "@/server/operator";

import { applicationsOf, connectionByName } from "./data";
import { SettingsForm } from "./settings-form";

/** A sign-in method's settings, and the applications that offer it. */
export default async function ConnectionSettingsPage({ params }: { params: Promise<{ name: string }> }) {
  const { operator } = await signedIn();
  const { name } = await params;
  const [connection, applications] = await Promise.all([connectionByName(name), applicationsOf(name)]);

  return (
    <>
      <SettingsForm connection={connection} editable={operator.can("update:connections")} />
      {applications !== null ? (
        <Card
          title="Applications that offer it"
          description={
            connection.is_domain_connection
              ? "Each of your applications chooses it on its own page. Every third-party application offers it too, as a domain sign-in method."
              : "Each of your applications chooses it on its own page."
          }
          flush={applications.items.length === 0}
        >
          {applications.items.length === 0 ? (
            <EmptyState title="None of your applications offers it">Open an application to offer it there.</EmptyState>
          ) : (
            <ul className="cl-badges">
              {applications.items.map((application) => (
                <li key={application.id}>
                  <Link
                    href={`/applications/${encodeURIComponent(application.id)}/connections` as Route}
                    className="cl-badge cl-badge-link"
                  >
                    {application.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {!applications.complete ? (
            <p className="cl-card-desc">Only the first five hundred applications were read.</p>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}
