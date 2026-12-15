import { describe, expect, it } from "vitest";

import { keepEdits } from "@/core/drafts";

describe("a draft over a newer copy of its record (issue 256)", () => {
  const base = { name: "Reports", tags: ["a"], on: false };

  it("keeps each field the operator changed and takes the others from the newer copy", () => {
    const mine = { ...base, on: true };
    const theirs = { name: "Acme Reports", tags: ["a", "b"], on: false };

    expect(keepEdits(base, mine, theirs)).toEqual({ name: "Acme Reports", tags: ["a", "b"], on: true });
  });

  it("keeps the operator's value where both changed the same field", () => {
    expect(keepEdits(base, { ...base, name: "Mine" }, { ...base, name: "Theirs" }).name).toBe("Mine");
  });

  it("compares fields as the form reads them", () => {
    const trimmed = (draft: typeof base) => ({ ...draft, name: draft.name.trim() });

    expect(keepEdits(base, { ...base, name: " Reports " }, { ...base, name: "Theirs" }, trimmed).name).toBe("Theirs");
  });
});
