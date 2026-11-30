import { describe, expect, it } from "vitest";

import { type ModelTokenKind, tokenizeModel } from "@/components/app/model-syntax";

const MODEL = `model
  schema 1.1

# Clavia's types
type user
type group
  relations
    define member: [user, group#member]
type document
  relations
    define owner: [user with in_company]
    define viewer: [user, user:*] or owner but not blocked from parent
condition in_company(clavia: map<any>, domain: string) {
  clavia.email.endsWith("@" + domain)
}
`;

const kinds = (source: string, kind: ModelTokenKind) =>
  tokenizeModel(source)
    .filter((token) => token.kind === kind)
    .map((token) => token.text);

describe("tokenizeModel", () => {
  it("gives the model back unchanged", () => {
    expect(
      tokenizeModel(MODEL)
        .map((token) => token.text)
        .join(""),
    ).toBe(MODEL);
  });

  it("finds the keywords", () => {
    expect(new Set(kinds(MODEL, "keyword"))).toEqual(
      new Set(["model", "schema", "type", "relations", "define", "with", "or", "but", "not", "from", "condition"]),
    );
  });

  it("names types, relations and conditions", () => {
    expect(kinds(MODEL, "type")).toEqual(["user", "group", "user", "group", "document", "user", "user", "user"]);
    expect(kinds(MODEL, "relation")).toEqual(["member", "member", "owner", "viewer", "owner", "blocked", "parent"]);
    expect(kinds(MODEL, "condition")).toEqual(["in_company", "in_company"]);
  });

  it("tells a comment from a relation after a type", () => {
    expect(kinds(MODEL, "comment")).toEqual(["# Clavia's types"]);
  });

  it("finds a condition's parameter types and literals", () => {
    expect(kinds(MODEL, "builtin")).toEqual(["map", "any", "string"]);
    expect(kinds(MODEL, "literal")).toEqual(["1.1", '"@"']);
  });

  it("reads a model half written", () => {
    const source = 'type doc\n  relations\n    define viewer: [user, "unfinished';
    expect(
      tokenizeModel(source)
        .map((token) => token.text)
        .join(""),
    ).toBe(source);
  });
});
