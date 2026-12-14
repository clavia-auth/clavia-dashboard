import { describe, expect, it } from "vitest";

import { fingerprint, shortFingerprint, shortKid, signingPosture, spanWords } from "@/core/keys";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const DAY = 86_400_000;
const at = (ago: number) => new Date(NOW - ago).toISOString();

describe("a key's ID in a sentence", () => {
  it("keeps its first and last four characters", () => {
    expect(shortKid("kZ3vQ8n1Lm2Xp0Wt7Rx4Hq8d2LmCe1Rq77Kd9QfA")).toBe("kZ3v…9QfA");
  });

  it("shows a short one whole", () => {
    expect(shortKid("key-1")).toBe("key-1");
  });
});

describe("a certificate's fingerprint", () => {
  const sha256 = "9c41aa00bb11cc22dd33ee44ff5566778899aabbccddeeff00112233445ee20b";

  it("is upper-case hex with a colon between bytes, as identity providers show it", () => {
    expect(fingerprint("9c41aa0b")).toBe("9C:41:AA:0B");
  });

  it("is shortened to its first and last two bytes in a table", () => {
    expect(shortFingerprint(sha256)).toBe("9C:41:…:E2:0B");
  });
});

describe("a span of time in words", () => {
  it("uses the largest whole unit", () => {
    expect(spanWords(31 * DAY + 5 * 3_600_000)).toBe("31 days");
    expect(spanWords(DAY)).toBe("1 day");
    expect(spanWords(5 * 3_600_000)).toBe("5 hours");
    expect(spanWords(60_000)).toBe("1 minute");
    expect(spanWords(20_000)).toBe("under a minute");
  });
});

describe("the signing keys' posture", () => {
  it("is in place when the next key has been published longer than relying parties keep the key set", () => {
    const posture = signingPosture(
      [
        { status: "next", created_at: at(31 * DAY) },
        { status: "active", created_at: at(120 * DAY) },
      ],
      NOW,
    );

    expect(posture).toMatchObject({
      state: "in-place",
      title: "The next key has been published for 31 days",
      prepareNext: false,
    });
    expect(posture?.body).toContain("had 31 days to add it");
  });

  it("needs attention when the next key is younger than an hour, the key set's cache", () => {
    expect(
      signingPosture(
        [
          { status: "active", created_at: at(120 * DAY) },
          { status: "next", created_at: at(10 * 60_000) },
        ],
        NOW,
      ),
    ).toMatchObject({ state: "attention", title: "The next key was published 10 minutes ago", prepareNext: false });
  });

  it("asks for a next key when there is none beside the active key", () => {
    expect(signingPosture([{ status: "active", created_at: at(DAY) }], NOW)).toMatchObject({
      state: "attention",
      title: "There is no next key",
      prepareNext: true,
    });
  });

  it("says nothing without an active key: the empty list says how to make one", () => {
    expect(signingPosture([], NOW)).toBeNull();
    expect(signingPosture([{ status: "retired", created_at: at(DAY) }], NOW)).toBeNull();
  });
});
