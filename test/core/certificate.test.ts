import { describe, expect, it } from "vitest";

import { certificateFileName, certificatePem } from "@/core/certificate";

describe("certificatePem", () => {
  it("wraps the base64 at 64 columns between the PEM lines (RFC 7468 §2)", () => {
    const der = "A".repeat(64) + "B".repeat(64) + "CCCC";

    expect(certificatePem(der)).toBe(
      `-----BEGIN CERTIFICATE-----\n${"A".repeat(64)}\n${"B".repeat(64)}\nCCCC\n-----END CERTIFICATE-----\n`,
    );
  });

  it("keeps a short certificate on one line", () => {
    expect(certificatePem("MAMCAQE=")).toBe("-----BEGIN CERTIFICATE-----\nMAMCAQE=\n-----END CERTIFICATE-----\n");
  });

  it("refuses what is not standard base64, a PEM or base64url included", () => {
    for (const notDer of ["", "-----BEGIN CERTIFICATE-----", "MAMC_QE-", "MAMCAQE"]) {
      expect(() => certificatePem(notDer)).toThrow(RangeError);
    }
  });
});

describe("certificateFileName", () => {
  it("names the file by the key's id", () => {
    expect(certificateFileName("NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs")).toBe(
      "NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs.pem",
    );
  });

  it("keeps a path out of a file name", () => {
    expect(certificateFileName("../a/b")).toBe("___a_b.pem");
  });
});
