import { describe, expect, it } from "vitest";

import { registrationFrom } from "@/app/(console)/applications/registration";

describe("registrationFrom", () => {
  it("reads the two ways a client registers itself", () => {
    expect(registrationFrom("open")).toBe("open");
    expect(registrationFrom("protected")).toBe("protected");
  });

  it("ignores anything else, so a bad query lists every application", () => {
    expect(registrationFrom(undefined)).toBeUndefined();
    expect(registrationFrom("")).toBeUndefined();
    expect(registrationFrom("OPEN")).toBeUndefined();
    expect(registrationFrom("all")).toBeUndefined();
  });
});
