import { describe, expect, it } from "vitest";

import { slugify } from "@/core/slug";

describe("an identifier made from a name", () => {
  it.each([
    ["Acme Reports", "acme-reports"],
    ["  Acme   Reports  ", "acme-reports"],
    ["Société Générale", "societe-generale"],
    ["Straße & Co.", "strasse-co"],
    ["Øresund Bygg", "oresund-bygg"],
    ["Łódź", "lodz"],
    ["ACME_2026", "acme-2026"],
    ["--Acme--", "acme"],
    ["日本", ""],
    ["", ""],
  ])("makes %j into %j", (name, slug) => {
    expect(slugify(name, 40)).toBe(slug);
  });

  it("is cut to its length, never ending on a hyphen", () => {
    expect(slugify("Acme Reports Europe", 13)).toBe("acme-reports");
    expect(slugify("a".repeat(60), 50)).toHaveLength(50);
  });

  it("never holds two hyphens in a row, so never a tenant's refused xn--", () => {
    expect(slugify("xn -- acme", 40)).toBe("xn-acme");
  });
});
