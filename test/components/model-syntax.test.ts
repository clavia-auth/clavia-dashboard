import { describe, expect, it } from "vitest";

import { type ModelTokenKind, tokenClass, tokenizeLines, tokenizeModel } from "@/components/app/model-syntax";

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

/** The canvas's model (ApiAuthz board), each kind of token its own colour. */
const REPORTS = `model
  schema 1.1

type user
type role
  relations
    define member: [user]

type report
  relations
    define owner: [user]
    define viewer: [user, role#member] or owner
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

  it("tells the types declared from the types a relation admits", () => {
    expect(kinds(MODEL, "type")).toEqual(["user", "group", "document"]);
    expect(kinds(MODEL, "reference")).toEqual(["user", "group#member", "user", "user", "user:*"]);
  });

  it("names relations, where they are defined and where an expression names them", () => {
    expect(kinds(MODEL, "relation")).toEqual(["member", "owner", "viewer", "owner", "blocked", "parent"]);
  });

  it("names conditions", () => {
    expect(kinds(MODEL, "condition")).toEqual(["in_company", "in_company"]);
  });

  it("gives the schema version a kind of its own", () => {
    expect(kinds(MODEL, "version")).toEqual(["1.1"]);
    expect(kinds(MODEL, "literal")).toEqual(['"@"']);
  });

  it("tells a comment from a relation after a type", () => {
    expect(kinds(MODEL, "comment")).toEqual(["# Clavia's types"]);
  });

  it("finds a condition's parameter types", () => {
    expect(kinds(MODEL, "builtin")).toEqual(["map", "any", "string"]);
  });

  it("colours the canvas's model as the canvas does: keywords, type names, relations, references, the version", () => {
    expect(kinds(REPORTS, "keyword")).toEqual([
      "model",
      "schema",
      "type",
      "type",
      "relations",
      "define",
      "type",
      "relations",
      "define",
      "define",
      "or",
    ]);
    expect(kinds(REPORTS, "type")).toEqual(["user", "role", "report"]);
    expect(kinds(REPORTS, "relation")).toEqual(["member", "owner", "viewer", "owner"]);
    expect(kinds(REPORTS, "reference")).toEqual(["user", "user", "user", "role#member"]);
    expect(kinds(REPORTS, "version")).toEqual(["1.1"]);
  });

  it("gives each kind its own class, and plain text none", () => {
    const classes = (["keyword", "type", "relation", "reference", "version"] as const).map(tokenClass);
    expect(classes).toEqual([
      "cl-code-keyword",
      "cl-code-type",
      "cl-code-relation",
      "cl-code-reference",
      "cl-code-version",
    ]);
    expect(new Set(classes).size).toBe(classes.length);
    expect(tokenClass("plain")).toBeNull();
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

describe("tokenizeLines", () => {
  it("splits the tokens into the model's lines, a last newline closing the last", () => {
    const lines = tokenizeLines("model\n  schema 1.1\n");

    expect(lines).toHaveLength(2);
    expect(lines[1]).toEqual([
      { kind: "plain", text: "  " },
      { kind: "keyword", text: "schema" },
      { kind: "plain", text: " " },
      { kind: "version", text: "1.1" },
    ]);
  });
});
