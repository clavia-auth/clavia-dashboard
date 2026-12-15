import type { Metadata } from "next";

import { TokenPager } from "@/components/app/token-pager";
import { EventTime } from "@/components/audit/event-time";
import { Card, Identifier, StatusChip } from "@/components/clavia";
import type { AuthorizationModel } from "@/core/management/schemas";
import { modelLanguage } from "@/server/container";
import { signedIn } from "@/server/operator";

import { fromEngine } from "../data";
import { EngineState } from "../engine-state";
import { VersionButton } from "./version-dialog";

export const metadata: Metadata = { title: "Versions" };

/** A model can be 256 KiB: a page holds a few. */
const PAGE_SIZE = 10;

/** Every model saved, kept by the decision engine as a version, newest first; the one in force marked. */
export default async function VersionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ apiId: string }>;
  searchParams: Promise<{ page_token?: string }>;
}) {
  const { api } = await signedIn();
  const { apiId } = await params;
  const { page_token: pageToken } = await searchParams;
  const read = await fromEngine(api.authorization.models(apiId, { pageSize: PAGE_SIZE, pageToken }));
  if (!read.ok) {
    return <EngineState read={read} />;
  }
  const { items, next_page_token: next } = read.value;

  return (
    <Card title="Versions of the model" description="Every model saved is kept. Newest first." flush>
      <div className="cl-table-wrap">
        <table className="cl-table cl-versions-table">
          <thead>
            <tr>
              <th scope="col">Version</th>
              <th scope="col">Saved</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((version) => {
              const model = version.model as AuthorizationModel;
              const text = modelLanguage().write(model) ?? JSON.stringify(model, null, 2);

              return (
                <tr key={version.id}>
                  <td>
                    <span className="cl-inline">
                      <Identifier value={version.id} name={`version ${version.id}`} />
                      {version.in_force ? <StatusChip state="in-place">In force</StatusChip> : null}
                    </span>
                  </td>
                  <td>
                    <EventTime value={version.created_at} />
                  </td>
                  <td className="cl-row-actions">
                    <VersionButton id={version.id} text={text} inForce={version.in_force} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TokenPager
        path={`/apis/${apiId}/authorization/versions`}
        query={{}}
        current={pageToken}
        next={next}
        count={items.length}
      />
    </Card>
  );
}
