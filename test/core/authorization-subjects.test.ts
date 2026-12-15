import { describe, expect, it } from "vitest";

import { idsToName, inParts, MAX_IDS } from "@/core/authorization/subjects";

const GRACE = "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f";
const ALAN = "0CE5E83D-DC05-4A31-A869-4EBA42AAAB18";
const ANALYST = "rol_S4f9Gh2Jk7Lp3Qa1";

describe("the subjects a page of relationships names", () => {
  it("gives each kind's ids once, in the order they first appear", () => {
    const wanted = idsToName([
      { type: "user", id: GRACE },
      { type: "role", id: ANALYST, relation: "member" },
      { type: "client", id: "reports-backend" },
      { type: "user", id: ALAN },
      { type: "user", id: GRACE },
      { type: "role", id: ANALYST, relation: "member" },
    ]);

    expect([...wanted]).toEqual([
      ["user", [GRACE, ALAN]],
      ["role", [ANALYST]],
      ["client", ["reports-backend"]],
    ]);
  });

  it("leaves out the wildcard and an id not in its kind's form, which Clavia would refuse the whole read for", () => {
    const wanted = idsToName([
      { type: "user", id: "*" },
      { type: "user", id: "u-grace" },
      { type: "client", id: "*" },
      { type: "client", id: "x".repeat(65) },
      { type: "client", id: "spa,beta" },
      { type: "role", id: "r-analyst" },
      { type: "role", id: "rol_short" },
    ]);

    expect([...wanted]).toEqual([["client", ["spa,beta"]]]);
  });

  it("names no type of the API's own, nor one named after an object's own properties", () => {
    const wanted = idsToName(
      ["team", "group", "constructor", "__proto__", "toString", "hasOwnProperty"].map((type) => ({ type, id: GRACE })),
    );

    expect(wanted.size).toBe(0);
  });
});

describe("ids in parts", () => {
  it("never puts more in one read than a list takes", () => {
    const ids = Array.from({ length: 2 * MAX_IDS + 1 }, (_, index) => `client-${index}`);

    expect(inParts(ids).map((part) => part.length)).toEqual([MAX_IDS, MAX_IDS, 1]);
    expect(inParts(ids).flat()).toEqual(ids);
    expect(inParts([])).toEqual([]);
  });
});
