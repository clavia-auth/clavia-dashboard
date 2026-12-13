import { describe, expect, it } from "vitest";

import { metadataFromRows, metadataRows } from "@/core/metadata-fields";

const metadata = { tenant: "acme", seats: 250, trial: false, manager: null, limits: { seats: 250 }, tags: ["a"] };

describe("metadata as rows", () => {
  it("edits text as it is, and numbers, booleans and null as their JSON", () => {
    expect(metadataRows(metadata).slice(0, 4)).toEqual([
      { key: "tenant", value: "acme", kind: "text" },
      { key: "seats", value: "250", kind: "literal" },
      { key: "trial", value: "false", kind: "literal" },
      { key: "manager", value: "null", kind: "literal" },
    ]);
  });

  it("shows objects and lists as JSON, to be edited in the JSON view", () => {
    expect(metadataRows(metadata).slice(4)).toEqual([
      { key: "limits", value: '{"seats":250}', kind: "nested" },
      { key: "tags", value: '["a"]', kind: "nested" },
    ]);
  });

  it("gives back the same object, types and nested values kept", () => {
    expect(metadataFromRows(metadataRows(metadata))).toEqual({ ok: true, metadata });
  });

  it("keeps a number typed as text as text", () => {
    expect(metadataFromRows([{ key: "code", value: "007", kind: "text" }])).toEqual({
      ok: true,
      metadata: { code: "007" },
    });
  });

  it("skips a row left empty", () => {
    expect(
      metadataFromRows([
        { key: "tenant", value: "acme", kind: "text" },
        { key: " ", value: "", kind: "text" },
      ]),
    ).toEqual({ ok: true, metadata: { tenant: "acme" } });
  });

  it("names the first row that cannot be read, and why", () => {
    expect(metadataFromRows([{ key: "a b", value: "x", kind: "text" }])).toEqual({
      ok: false,
      row: 0,
      problem: "A key is letters, digits, _ and - only.",
    });
    expect(
      metadataFromRows([
        { key: "plan", value: "a", kind: "text" },
        { key: "plan", value: "b", kind: "text" },
      ]),
    ).toMatchObject({ ok: false, row: 1 });
    expect(metadataFromRows([{ key: "seats", value: "lots", kind: "literal" }])).toEqual({
      ok: false,
      row: 0,
      problem: "Not valid JSON.",
    });
    expect(metadataFromRows([{ key: "seats", value: '"250"', kind: "literal" }])).toEqual({
      ok: false,
      row: 0,
      problem: "A number, true, false or null.",
    });
  });

  it("refuses a key that is an object's own name no more than any other", () => {
    expect(metadataFromRows([{ key: "toString", value: "x", kind: "text" }])).toEqual({
      ok: true,
      metadata: { toString: "x" },
    });
  });
});
