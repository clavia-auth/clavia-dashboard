import type { Metadata, Route } from "next";

import { RelativeTime } from "@/components/app/relative-time";
import { Button, Card } from "@/components/clavia";
import { signedIn } from "@/server/operator";

import { MetadataForm } from "../../metadata-form";
import { updateOrganizationMetadata } from "../actions";
import { organizationById } from "./data";
import { OrganizationSettingsForm } from "./organization-settings-form";

export const metadata: Metadata = { title: "Settings" };

/** The organization's name and display name, its metadata, and when it was made. */
export default async function OrganizationSettingsPage({ params }: { params: Promise<{ organizationId: string }> }) {
  const { operator } = await signedIn();
  const { organizationId } = await params;
  const organization = await organizationById(organizationId);
  const editable = operator.can("update:organizations");

  return (
    <>
      <OrganizationSettingsForm organization={organization} editable={editable} />
      <MetadataForm
        field="metadata"
        metadata={organization.metadata}
        title="Metadata"
        description="Facts only operators write about it, such as a plan or a contract number. Saving replaces the whole set."
        action={updateOrganizationMetadata.bind(null, organization.id)}
        version={JSON.stringify(organization.metadata)}
        editable={editable}
        missing={editable ? null : "update:organizations"}
      />
      <Card
        title="History"
        actions={
          operator.can("read:audit_events") ? (
            <Button
              variant="quiet"
              size="sm"
              href={`/audit?target_type=organization&target_id=${encodeURIComponent(organization.id)}` as Route}
            >
              Open in the audit log
            </Button>
          ) : undefined
        }
      >
        <dl className="cl-facts">
          <dt>Created</dt>
          <dd>
            <RelativeTime value={organization.created_at} />
          </dd>
        </dl>
      </Card>
    </>
  );
}
