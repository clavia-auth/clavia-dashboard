import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ActorLabel } from "@/components/audit/actor-label";

describe("an actor in a table cell (#240)", () => {
  it("shows an id nobody named in monospace, as the audit log does", () => {
    expect(renderToStaticMarkup(<ActorLabel name={{ label: "4a7c0e2b…", mono: true, phrase: false }} />)).toBe(
      '<span class="cl-mono">4a7c0e2b…</span>',
    );
  });

  it("shows a name or a phrase as text", () => {
    expect(renderToStaticMarkup(<ActorLabel name={{ label: "ada@acme.example", mono: false, phrase: false }} />)).toBe(
      "ada@acme.example",
    );
    expect(renderToStaticMarkup(<ActorLabel name={{ label: "Clavia", mono: false, phrase: false }} />)).toBe("Clavia");
  });
});
