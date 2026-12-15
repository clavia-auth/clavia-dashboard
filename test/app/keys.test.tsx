import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CertificateContent } from "@/app/(console)/keys/certificate-dialog";
import EncryptionKeysPage from "@/app/(console)/keys/encryption/page";
import SigningKeysPage from "@/app/(console)/keys/page";
import SamlKeysPage from "@/app/(console)/keys/saml/page";
import {
  encryptionState,
  prepareNextDialog,
  revokeDialog,
  rotateAndRevokeDialog,
  rotateDialog,
  rotateEncryptionDialog,
  rotateSamlDialog,
  signingKeyDoes,
  signingKeyLeaves,
  tokensRevoked,
} from "@/app/(console)/keys/words";
import { ConsequenceDialog, Verbatim } from "@/components/clavia";
import { ManagementError } from "@/core/management/errors";
import type { EncryptionKey, ManagementScope, SamlKey, SigningKey } from "@/core/management/schemas";

const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));
const published = vi.hoisted(() => ({ metadata: null as Record<string, unknown> | null }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/discovery", () => ({ discovery: async () => published.metadata }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/keys",
  unstable_rethrow: () => {},
}));
vi.mock("@/app/(console)/keys/actions", () => {
  const action = async () => ({ status: "idle" });
  return {
    rotateSigningKey: action,
    rotateAndRevokeSigningKey: action,
    prepareNextSigningKey: action,
    revokeSigningKey: action,
    rotateSamlKeys: action,
    rotateEncryptionKey: action,
    prepareNextEncryptionKey: action,
    revocationCount: async () => ({ status: "counting" }),
  };
});

const NOW = Date.parse("2026-12-14T12:00:00Z");
const DAY = 86_400_000;
const ago = (ms: number) => new Date(NOW - ms).toISOString();

const NEXT_KID = "kZ3vQ8n1Lm2Xp0Wt7Rx4Hq8d2LmCe1Rq77Kd9QfA";
const ACTIVE_KID = "Hq8dT5c0Yb6Nw3Pj1Vs9Ga4Ue2Ko7Zi8Mf5Lr2LmC";
const RETIRED_KID = "p0WtB2h7Xn4Jd9Qe3Sa6Fk1Ly8Ug5Ov0Ic2Mz7c7Rx";

function signingKey(changes: Partial<SigningKey>): SigningKey {
  return {
    kid: ACTIVE_KID,
    algorithm: "RS256",
    status: "active",
    published: true,
    created_at: ago(120 * DAY),
    activated_at: "2026-08-14T09:00:00Z",
    retired_at: null,
    published_until: null,
    revoked_at: null,
    certificate: "MIIBszCCAVmgAwIBAgIUAA==",
    certificate_sha1: "a1".repeat(20),
    certificate_sha256: "b2".repeat(32),
    certificate_valid_until: "2036-08-14T09:00:00Z",
    ...changes,
  } as SigningKey;
}

const NEXT = signingKey({ kid: NEXT_KID, status: "next", created_at: ago(31 * DAY), activated_at: null });
const ACTIVE = signingKey({ retires_until: "2027-01-02T12:00:00Z" });
const RETIRED = signingKey({
  kid: RETIRED_KID,
  status: "retired",
  created_at: ago(300 * DAY),
  activated_at: "2026-03-01T09:00:00Z",
  retired_at: "2026-08-14T09:00:00Z",
  published_until: "2026-12-28T09:00:00Z",
});

function encryptionKey(changes: Partial<EncryptionKey>): EncryptionKey {
  return {
    kid: "e0BfR7t2Yh9Wq4Lm6Np1Xc8Vb3Zs5Kd0Jg2Fa7Nq3NaP",
    algorithm: "RSA-OAEP-256",
    bits: 3072,
    status: "active",
    published: true,
    decrypts: true,
    created_at: ago(60 * DAY),
    activated_at: ago(30 * DAY),
    retired_at: null,
    decrypts_until: null,
    ...changes,
  } as EncryptionKey;
}

function samlKey(changes: Partial<SamlKey>): SamlKey {
  return {
    kid: "s1",
    usage: "signing",
    status: "current",
    certificate: "MIIB",
    certificate_sha256: `9c41${"00".repeat(28)}e20b`,
    valid_until: "2036-12-13T00:00:00Z",
    created_at: ago(10 * DAY),
    promoted_at: ago(10 * DAY),
    retired_at: null,
    ...changes,
  } as SamlKey;
}

const html = async (element: React.ReactElement | Promise<React.ReactElement>) =>
  renderToStaticMarkup(await element)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

const dialog = (content: Parameters<typeof ConsequenceDialog>[0]) =>
  html(<ConsequenceDialog {...content} />).then((markup) => markup);

const lists = ({
  signing = [NEXT, ACTIVE, RETIRED] as SigningKey[] | Error,
  encryption = [encryptionKey({ status: "next", activated_at: null }), encryptionKey({})] as EncryptionKey[] | Error,
  saml = [samlKey({}), samlKey({ kid: "s2", usage: "encryption" })] as SamlKey[] | Error,
} = {}) => {
  const answer =
    <T,>(value: T[] | Error) =>
    async () => {
      if (value instanceof Error) throw value;
      return value;
    };
  signedIn.api = {
    signingKeys: { list: answer(signing) },
    encryptionKeys: { list: answer(encryption) },
    samlKeys: { list: answer(saml) },
  };
};

const ALL: ManagementScope[] = ["read:signing_keys", "create:signing_keys", "delete:signing_keys"];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  signedIn.scopes = ALL;
  published.metadata = { jwks_uri: "https://auth.acme.example/.well-known/jwks.json" };
  lists();
});

afterEach(() => {
  vi.useRealTimers();
});

/** A value as Verbatim prints it: hyphens kept with the character after them. */
const verbatim = (value: string) => renderToStaticMarkup(<Verbatim value={value} />);

describe("the Signing keys tab", () => {
  it("shows the page's head, its tabs with their counts, and the posture line", async () => {
    const markup = await html(SigningKeysPage());

    expect(markup).toContain('<h1 class="cl-head-title">Keys</h1>');
    expect(markup).toContain("Each goes next → active → retired");
    expect(markup).toMatch(/Signing keys<span class="cl-tab-count">3<\/span>/);
    expect(markup).toMatch(/Encryption keys<span class="cl-tab-count">2<\/span>/);
    expect(markup).toMatch(/SAML keys<span class="cl-tab-count">2<\/span>/);
    expect(markup).toContain('aria-label="Kinds of key"');
    expect(markup).toContain("The next key has been published for 31 days");
    expect(markup).toContain(verbatim("https://auth.acme.example/.well-known/jwks.json"));
  });

  it("lists each key with its state, what it does, when it leaves, and its certificate or Revoke…", async () => {
    const markup = await html(SigningKeysPage());

    expect(markup).toContain("kZ3v…9QfA");
    expect(markup).toContain("Published 31 days ago; signs nothing yet");
    expect(markup).toContain("Signs every token since 14 August 2026");
    expect(markup).toContain("Stopped signing 14 August 2026");
    expect(markup).toContain("Leaves the key set 28 December 2026");
    expect(markup).toContain('aria-label="Certificate of key kZ3v…9QfA"');
    expect(markup).toContain('aria-label="Certificate of key Hq8d…2LmC"');
    expect(markup).toContain('aria-label="Revoke key p0Wt…c7Rx"');
    expect(markup).not.toContain('aria-label="Certificate of key p0Wt…c7Rx"');
  });

  it("offers Rotate… and A key may be exposed… in the head, with the scopes they need", async () => {
    expect(await html(SigningKeysPage())).toMatch(/Rotate…<\/button>[\s\S]*A key may be exposed…<\/button>/);

    signedIn.scopes = ["read:signing_keys", "create:signing_keys"];
    const rotateOnly = await html(SigningKeysPage());
    expect(rotateOnly).toContain("Rotate…");
    expect(rotateOnly).not.toContain("A key may be exposed…");
    expect(rotateOnly).not.toContain("Revoke…");

    signedIn.scopes = ["read:signing_keys"];
    const readOnly = await html(SigningKeysPage());
    expect(readOnly).not.toContain("Rotate…");
    expect(readOnly).toContain('aria-label="Certificate of key p0Wt…c7Rx"');
  });

  it("asks for a next key when there is none, with the way to prepare one", async () => {
    lists({ signing: [ACTIVE] });

    const markup = await html(SigningKeysPage());

    expect(markup).toContain("There is no next key");
    expect(markup).toContain("Prepare next key…");
  });

  it("says the server makes the first key at its console, never on first use, and offers no rotation", async () => {
    lists({ signing: [] });

    const markup = await html(SigningKeysPage());

    expect(markup).toContain("No signing key yet");
    expect(markup).toContain("issuing a token without a key is an error, and the server never makes one on its own");
    expect(markup).toContain('<code class="cl-word">bin/clavia keys:generate</code>');
    expect(markup).not.toContain("Rotate…");
    expect(markup).not.toContain("first time it needs to sign");
  });

  it("says where a key management service holds them, without a count", async () => {
    lists({ signing: new ManagementError("conflict", "The signing keys are held by AWS KMS.") });

    const markup = await html(SigningKeysPage());

    expect(markup).toContain("The signing keys are kept elsewhere");
    expect(markup).toContain("The signing keys are held by AWS KMS.");
    expect(markup).toMatch(/>Signing keys<\/a>/);
    expect(markup).not.toContain("Rotate…");
  });

  it("names the scope it needs", async () => {
    signedIn.scopes = [];

    expect(await html(SigningKeysPage())).toContain("read:signing_keys");
  });
});

describe("the Encryption keys tab", () => {
  it("lists the keys with their algorithm and size, and rotates them from the card's foot", async () => {
    const markup = await html(EncryptionKeysPage());

    expect(markup).toContain("RSA-OAEP-256 · 3072");
    expect(markup).toContain("Opens requests until");
    expect(markup).toContain("Rotate encryption key…");
    expect(markup).not.toContain("There is no next encryption key");
  });

  it("says how to make the first key, without a backtick", async () => {
    lists({ encryption: [] });

    const markup = await html(EncryptionKeysPage());

    expect(markup).toContain("No encryption key yet");
    expect(markup).toContain('<code class="cl-word">bin/clavia encryption-keys:generate</code>');
    expect(markup).not.toContain("`");
    expect(markup).not.toContain("Rotate encryption key…");
  });

  it("asks for a next key beside an active one", async () => {
    lists({ encryption: [encryptionKey({})] });

    expect(await html(EncryptionKeysPage())).toContain("There is no next encryption key");
  });

  it("says when a retired key stops opening requests", async () => {
    lists({
      encryption: [encryptionKey({ status: "retired", decrypts: true, decrypts_until: "2026-12-20T00:00:00Z" })],
    });

    expect(await html(EncryptionKeysPage())).toContain("20 December 2026");
  });
});

describe("the SAML keys tab", () => {
  it("shows each certificate by its fingerprint, what it is for and its place", async () => {
    const markup = await html(SamlKeysPage());

    expect(markup).toContain("9C:41:…:E2:0B");
    expect(markup).toContain("Signs requests");
    expect(markup).toContain("Opens encrypted assertions");
    expect(markup).toContain("13 December 2036");
    expect(markup).toContain("Rotate SAML keys…");
  });

  it("offers to generate them when there are none", async () => {
    lists({ saml: [] });

    const markup = await html(SamlKeysPage());

    expect(markup).toContain("No SAML key yet");
    expect(markup).toContain("Generate SAML keys…");
  });
});

describe("a signing key in words", () => {
  it("says what each does and when it leaves the key set", () => {
    expect(signingKeyDoes(NEXT, NOW)).toBe("Published 31 days ago; signs nothing yet");
    expect(signingKeyDoes(ACTIVE, NOW)).toBe("Signs every token since 14 August 2026");
    expect(signingKeyDoes(RETIRED, NOW)).toBe("Stopped signing 14 August 2026");
    expect(signingKeyLeaves(ACTIVE)).toBeNull();
    expect(signingKeyLeaves(RETIRED)).toBe("Leaves the key set 28 December 2026");
    expect(signingKeyLeaves({ ...RETIRED, published: false })).toBe("Left the key set");
    expect(
      signingKeyLeaves({ ...RETIRED, status: "revoked", published: false, revoked_at: "2026-11-02T09:00:00Z" }),
    ).toBe("Left the key set 2 November 2026");
  });

  it("names an encryption key's place", () => {
    expect(encryptionState({ status: "next", decrypts: true })).toBe("Next");
    expect(encryptionState({ status: "retired", decrypts: false })).toBe("Retired, opens nothing");
  });
});

describe("the keys' dialogs", () => {
  const actions = { open: true, onConfirm: () => {}, onCancel: () => {} };

  it("rotating names the next key, what retires and until when, and that nothing stops", async () => {
    const markup = await dialog({ ...actions, ...rotateDialog({ active: ACTIVE, next: NEXT, now: NOW }) });

    expect(markup).toContain("Rotate the signing key?");
    expect(markup).toContain("The routine change: the next key, published 31 days ago, starts signing.");
    expect(markup).toContain("kZ3v…9QfA becomes the active key and signs every new token.");
    expect(markup).toContain(
      "Hq8d…2LmC retires: still published until 2 January 2027, it verifies the tokens it signed until they expire.",
    );
    expect(markup).not.toContain("twice the longest token lifetime");
    expect(markup).toContain("Nothing. The current key keeps verifying the tokens it signed until they expire.");
    expect(markup).toContain("Needs create:signing_keys: you hold it.");
    expect(markup).not.toContain("Cannot be undone");
  });

  it("rotating with a next key under an hour old says who may refuse its tokens", () => {
    const young = { ...NEXT, created_at: ago(5 * 60_000) };

    expect(rotateDialog({ active: ACTIVE, next: young, now: NOW }).stops).toContain("up to an hour");
  });

  it("rotating with no next key says a fresh key nobody has seen signs", () => {
    const content = rotateDialog({ active: ACTIVE, next: null, now: NOW });

    expect(content.children).toContain("a fresh key that nobody has seen yet starts signing");
    expect(content.stops).toContain("relying parties that pin keys");
    expect(content.steps?.[1]).toContain("still published until 2 January 2027");
  });

  it("rotating says the retiring key stays published without a date where Clavia gives none", () => {
    const content = rotateDialog({ active: { ...ACTIVE, retires_until: null }, next: NEXT, now: NOW });

    expect(content.steps?.[1]).toBe(
      "Hq8d…2LmC retires: still published, it verifies the tokens it signed until they expire.",
    );
  });

  it("rotating and revoking cannot be undone, names both keys, and asks for “revoke”", async () => {
    const markup = await dialog({
      ...actions,
      ...rotateAndRevokeDialog({ active: ACTIVE, next: NEXT, count: { status: "counting" } }),
    });

    expect(markup).toContain("Cannot be undone");
    expect(markup).toContain("A key may be exposed: rotate and revoke?");
    expect(markup).toContain("Hq8d…2LmC (active) and kZ3v…9QfA (next) are revoked");
    expect(markup).toContain("Your own dashboard session too");
    expect(markup).toContain("Needs create:signing_keys and delete:signing_keys: you hold both.");
    expect(markup).toMatch(/Type <span class="cl-word">revoke<\/span> to confirm/);
    expect(markup).toContain("Rotate and revoke 2 keys");
    expect(rotateAndRevokeDialog({ active: ACTIVE, next: null, count: { status: "failed" } }).confirmLabel).toBe(
      "Rotate and revoke 1 key",
    );
  });

  it("rotating and revoking says how many live tokens the active key takes along, once Clavia has counted", () => {
    const stops = (count: Parameters<typeof rotateAndRevokeDialog>[0]["count"]) =>
      rotateAndRevokeDialog({ active: ACTIVE, next: NEXT, count }).stops;

    expect(stops({ status: "counting" })).toContain("that have not expired yet (counting them…), refused by Clavia");
    expect(stops({ status: "counted", tokens: { exact: 12, estimated: 1890 } })).toContain(
      "that have not expired yet (12 tokens, and about 1,900 older ones), refused by Clavia at once",
    );
    expect(stops({ status: "failed" })).toContain("that have not expired yet, refused by Clavia at once");
    expect(stops({ status: "counted", tokens: { exact: 0, estimated: 0 } })).toBe(
      "The ID tokens Hq8d…2LmC signed; every JWT access token it signed has expired.",
    );
  });

  it("revoking a retired key says when it retired, and asks for “revoke”", async () => {
    const markup = await dialog({ ...actions, ...revokeDialog(RETIRED, { status: "counting" }) });

    expect(markup).toContain("Revoke p0Wt…c7Rx?");
    expect(markup).toContain("It retired on 14 August 2026 and still verifies the tokens it signed.");
    expect(markup).toContain("Everything signed by the active key.");
    expect(markup).toContain("Needs delete:signing_keys: you hold it.");
    expect(markup).toContain("Revoke key");
    expect(markup).toContain("The JWT access tokens p0Wt…c7Rx signed that have not expired yet (counting them…):");
  });

  it("revoking a retired key says how many live tokens it takes along, once Clavia has counted", () => {
    const stops = (count: Parameters<typeof revokeDialog>[1]) => revokeDialog(RETIRED, count).stops;

    expect(stops({ status: "counted", tokens: { exact: 12, estimated: 0 } })).toMatch(
      /^The JWT access tokens p0Wt…c7Rx signed that have not expired yet \(12 tokens\): Clavia refuses them at once/,
    );
    expect(stops({ status: "failed" })).toMatch(/^The JWT access tokens p0Wt…c7Rx signed that have not expired yet: /);
    expect(stops({ status: "counted", tokens: { exact: 0, estimated: 0 } })).toBe(
      "Nothing live: every JWT access token p0Wt…c7Rx signed has expired. APIs stop accepting its signature once they read the key set again (up to an hour).",
    );
  });

  it("says the tokens a revocation takes, the exact ones as a number and the older ones as an estimate", () => {
    expect(tokensRevoked({ exact: 12, estimated: 0 })).toBe("12 tokens");
    expect(tokensRevoked({ exact: 1, estimated: 0 })).toBe("1 token");
    expect(tokensRevoked({ exact: 0, estimated: 1890 })).toBe("about 1,900 tokens");
    expect(tokensRevoked({ exact: 12, estimated: 1890 })).toBe("12 tokens, and about 1,900 older ones");
    expect(tokensRevoked({ exact: 2048, estimated: 7 })).toBe("2,048 tokens, and about 7 older ones");
    expect(tokensRevoked({ exact: 0, estimated: 0 })).toBeNull();
  });

  it("preparing a next key is contained", () => {
    expect(prepareNextDialog()).toMatchObject({ title: "Prepare a next key?", confirmLabel: "Prepare next key" });
  });

  it("rotating the encryption key leaves the signing keys alone", () => {
    const content = rotateEncryptionDialog({ active: encryptionKey({}), next: null, now: NOW });

    expect(content.keeps).toContain("The signing keys");
    expect(content.steps?.[0]).toBe("A fresh key becomes active: applications encrypt their requests to it.");
  });

  it("the SAML rollover says which step comes next", () => {
    expect(rotateSamlDialog([]).title).toBe("Generate the SAML keys?");
    expect(rotateSamlDialog([{ status: "current" }]).title).toBe("Start a rotation of the SAML keys?");
    expect(rotateSamlDialog([{ status: "current" }, { status: "next" }]).title).toBe("Promote the next SAML keys?");
  });

  it("a certificate shows its PEM, its key and its fingerprints", async () => {
    const markup = await html(
      <CertificateContent
        titleId="t"
        kid={ACTIVE_KID}
        pem={"-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n"}
        sha1={"a1".repeat(20)}
        sha256={"b2".repeat(32)}
        validUntil="2036-08-14T09:00:00Z"
        onClose={() => {}}
      />,
    );

    expect(markup).toContain("Signing certificate");
    expect(markup).toContain("Valid until 14 August 2036");
    expect(markup).toContain("-----BEGIN CERTIFICATE-----");
    expect(markup).toContain("SHA-1 fingerprint");
    expect(markup).toContain("SHA-256 fingerprint");
    expect(markup).toContain('aria-label="Download the certificate"');
    // The key ID and the fingerprints each under their name, the dialog's width (#262): beside it, they broke.
    expect(markup).toContain('<dl class="cl-facts cl-facts-stacked">');
  });
});
