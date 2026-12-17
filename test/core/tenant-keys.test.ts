import { describe, expect, it } from "vitest";

import type { TenantKeys } from "@/core/management/schemas";
import {
  atProvider,
  KEY_KINDS,
  KEY_REFERENCE,
  keyKind,
  providerAvailable,
  referenceFields,
  referenceList,
} from "@/core/tenant-keys";

const ARN = "arn:aws:kms:eu-west-1:111122223333:key/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";
const NONE: TenantKeys = { signing: null, encryption: null, saml_signing: null, saml_encryption: null };
const kind = (name: string) => keyKind(name)!;

describe("a tenant's keys by kind", () => {
  it("are three kinds, the SAML pair one of them, each on its backend's provider", () => {
    expect(KEY_KINDS.map(({ kind, usages, backend }) => [kind, usages, backend])).toEqual([
      ["signing", ["signing"], "signing"],
      ["encryption", ["encryption"], "signing"],
      ["saml", ["saml_signing", "saml_encryption"], "saml"],
    ]);
  });

  it("are at the provider once every usage of the kind is named there", () => {
    const keys = { ...NONE, signing: { active: ARN, next: null, retired: [] } };

    expect(atProvider(keys, kind("signing"))).toBe(true);
    expect(atProvider(keys, kind("encryption"))).toBe(false);
    expect(atProvider({ ...keys, saml_signing: keys.signing }, kind("saml"))).toBe(false);
  });

  it("can move there only where the instance keeps that backend's keys at a provider, as far as is known", () => {
    const providers = { signing: true, saml: false };

    expect(providerAvailable(kind("encryption"), providers)).toBe(true);
    expect(providerAvailable(kind("saml"), providers)).toBe(false);
    expect(providerAvailable(kind("signing"), { signing: undefined, saml: undefined })).toBeUndefined();
  });
});

describe("references", () => {
  it("are visible ASCII, 512 characters at most", () => {
    expect(KEY_REFERENCE.test(ARN)).toBe(true);
    expect(KEY_REFERENCE.test("projects/p/locations/l/keyRings/r/cryptoKeys/k/cryptoKeyVersions/1")).toBe(true);
    expect(KEY_REFERENCE.test("a key")).toBe(false);
    expect(KEY_REFERENCE.test("")).toBe(false);
    expect(KEY_REFERENCE.test("k".repeat(513))).toBe(false);
  });

  it("are read one a line for the retired ones, blank lines left out", () => {
    expect(referenceList(` ${ARN}\n\n  key/two \n`)).toEqual([ARN, "key/two"]);
    expect(referenceList("")).toEqual([]);
  });

  it("fill the form from what Clavia holds, or start empty", () => {
    expect(referenceFields({ active: ARN, next: "key/next", retired: ["key/a", "key/b"] })).toEqual({
      active: ARN,
      next: "key/next",
      retired: "key/a\nkey/b",
    });
    expect(referenceFields(null)).toEqual({ active: "", next: "", retired: "" });
  });
});
