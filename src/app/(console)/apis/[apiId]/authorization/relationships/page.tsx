import type { Metadata, Route } from "next";
import Form from "next/form";
import Link from "next/link";

import { Restricted } from "@/components/app/restricted";
import { TokenPager } from "@/components/app/token-pager";
import { Button, Card, EmptyState } from "@/components/clavia";
import { objectTypes, parseObject, subjectNotation } from "@/core/authorization/model";
import type { RelationshipPage, RelationshipSubject } from "@/core/management/schemas";
import { signedIn } from "@/server/operator";

import { authorizationOf, type EngineRead, fromEngine, subjectNames } from "../data";
import { EngineEmpty, EngineState } from "../engine-state";

export const metadata: Metadata = { title: "Relationships" };

const PAGE_SIZE = 50;

/**
 * The relationships written on one of the API's own objects, as the API wrote them: read-only, one object at a time,
 * as OpenFGA reads them. Nothing worked out through other relations is shown; that is what a decision is for. A
 * person, an application or a role is named where the operator may read it, and opens its own page.
 */
export default async function RelationshipsPage({
  params,
  searchParams,
}: {
  params: Promise<{ apiId: string }>;
  searchParams: Promise<{ object?: string; page_token?: string }>;
}) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:relationships")) {
    return <Restricted scope="read:relationships" what="this API's relationships" />;
  }
  const { apiId } = await params;
  const { object = "", page_token: pageToken } = await searchParams;
  const authorization = await authorizationOf(apiId);
  if (authorization === null) {
    return <EngineState read={{ ok: false, reason: "no_store", message: "" }} />;
  }
  const types = objectTypes(authorization.model);
  const base = `/apis/${apiId}/authorization/relationships`;

  return (
    <Card
      title="Relationships"
      description="Read what the API wrote about one of its objects. Who holds a role is on the Roles pages."
      flush
    >
      <Form action={base as Route} scroll={false} className="cl-toolbar cl-object-form">
        <input
          className="cl-input cl-input-mono"
          name="object"
          defaultValue={object}
          aria-label="Object, as type:id"
          aria-describedby="relationships-object-types"
          placeholder={types[0] === undefined ? "type:id" : `${types[0]}:id`}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
        />
        <Button variant="primary" type="submit">
          Read
        </Button>
        <span id="relationships-object-types" className="cl-field-help">
          {types.length === 0
            ? "The model declares no type of the API's own yet."
            : `type:id, one of the API's types: ${types.join(", ")}.`}
        </span>
      </Form>
      <Relationships
        object={object}
        pageToken={pageToken}
        types={types}
        base={base}
        read={(notation) =>
          fromEngine(api.authorization.relationships(apiId, notation, { pageSize: PAGE_SIZE, pageToken }))
        }
      />
    </Card>
  );
}

async function Relationships({
  object,
  pageToken,
  types,
  base,
  read,
}: {
  object: string;
  pageToken: string | undefined;
  types: readonly string[];
  base: string;
  read: (notation: string) => Promise<EngineRead<RelationshipPage>>;
}) {
  if (object.trim() === "") {
    return (
      <EmptyState title="Name an object">
        Its type and id, as the API writes them, such as {types[0] ?? "document"}:q3-report.
      </EmptyState>
    );
  }
  const parsed = parseObject(object);
  if (parsed === null) {
    return (
      <EmptyState title="Not an object">
        An object is type:id: a type, a colon and an id, with no space or #.
      </EmptyState>
    );
  }
  if (!types.includes(parsed.type)) {
    return (
      <EmptyState title={`${parsed.type} is not one of the API's types`}>
        {types.length === 0 ? "The model declares no type of the API's own." : `Its types are ${types.join(", ")}.`}
      </EmptyState>
    );
  }
  const notation = `${parsed.type}:${parsed.id}`;
  const result = await read(notation);
  if (!result.ok) {
    return <EngineEmpty read={result} />;
  }
  const { items, next_page_token: next } = result.value;
  if (items.length === 0) {
    return (
      <EmptyState title="No relationships">
        The API has written nothing on {notation}
        {pageToken === undefined ? "" : " past the first page"}.
      </EmptyState>
    );
  }
  const names = await subjectNames(items.map((relationship) => relationship.subject));
  const browse = (subject: RelationshipSubject) =>
    `${base}?${new URLSearchParams({ object: `${subject.type}:${subject.id}` })}` as Route;

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table cl-relationships-table">
          <thead>
            <tr>
              <th scope="col">Relation</th>
              <th scope="col">Subject</th>
              <th scope="col">Condition</th>
            </tr>
          </thead>
          <tbody>
            {items.map((relationship) => {
              const subject = subjectNotation(relationship.subject);
              const href = subjectLink(relationship.subject, types, browse);
              const name = names.get(`${relationship.subject.type}:${relationship.subject.id}`);
              const shown = name ?? subject;

              return (
                <tr key={`${relationship.relation} ${subject}`}>
                  <td>
                    <span className="cl-mono">{relationship.relation}</span>
                  </td>
                  <td>
                    {href === null ? (
                      <span className={name === undefined ? "cl-mono" : undefined}>{shown}</span>
                    ) : (
                      <Link href={href} className={name === undefined ? "cl-mono" : undefined}>
                        {shown}
                      </Link>
                    )}
                    {name === undefined ? null : <span className="cl-sub cl-mono">{subject}</span>}
                  </td>
                  <td>
                    {relationship.condition === undefined ? (
                      <span className="cl-muted">—</span>
                    ) : (
                      <span className="cl-mono cl-break">
                        {relationship.condition.name}
                        {relationship.condition.context !== undefined &&
                        Object.keys(relationship.condition.context).length > 0
                          ? ` ${JSON.stringify(relationship.condition.context)}`
                          : ""}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TokenPager path={base} query={{ object: notation }} current={pageToken} next={next} count={items.length} />
    </>
  );
}

/** Where a subject is shown: a person, an application or a role in its own section; the API's own objects here. */
function subjectLink(
  subject: RelationshipSubject,
  types: readonly string[],
  browse: (subject: RelationshipSubject) => Route,
): Route | null {
  const id = encodeURIComponent(subject.id);
  switch (subject.type) {
    case "user":
      return subject.id === "*" ? null : (`/users/${id}` as Route);
    case "client":
      return subject.id === "*" ? null : (`/applications/${id}` as Route);
    case "role":
      return `/roles/${id}` as Route;
    default:
      return types.includes(subject.type) && subject.id !== "*" ? browse(subject) : null;
  }
}
