import { describe, expect, it } from "vitest";

import {
  ACCENT_COLOR,
  accentTextColor,
  backgroundContrast,
  CLAVIA_GROUND,
  keptColour,
  logoPreview,
} from "@/core/branding";

describe("an application's accent colour", () => {
  it("is # and six hexadecimal digits, nothing else", () => {
    expect(ACCENT_COLOR.test("#0f766e")).toBe(true);
    expect(ACCENT_COLOR.test("#0F766E")).toBe(true);
    for (const value of ["0f766e", "#0f7", "red", "#0f766e;}", "#0f766e\n"]) {
      expect(ACCENT_COLOR.test(value)).toBe(false);
    }
  });

  it("carries the text Clavia draws on it: white on a deep colour, dark ink on a pale one", () => {
    expect(accentTextColor("#2d6a4f")).toBe("#ffffff");
    expect(accentTextColor("#000000")).toBe("#ffffff");
    expect(accentTextColor("#f9e27d")).toBe("#12211a");
    expect(accentTextColor("#ffffff")).toBe("#12211a");
  });
});

describe("a chosen logo's preview", () => {
  it("is a data: URL of the file, which the console's img-src allows", async () => {
    const bytes = Uint8Array.from({ length: 70_000 }, (_, i) => i % 256);
    const preview = await logoPreview(new Blob([bytes], { type: "image/png" }));

    expect(preview?.startsWith("data:image/png;base64,")).toBe(true);
    expect(Buffer.from(preview!.slice("data:image/png;base64,".length), "base64")).toEqual(Buffer.from(bytes));
  });

  it("keeps the file's type, Clavia judging it when it is saved", async () => {
    expect(await logoPreview(new Blob(["GIF89a"], { type: "image/gif" }))).toBe("data:image/gif;base64,R0lGODlh");
  });
});

describe("the colour over a newer copy, after a save refused because the application changed meanwhile", () => {
  const ours = "#1f4e8c";
  const theirs = "#7a2e8f";

  it("keeps the colour the operator typed, emptied included", () => {
    expect(keptColour("", ours, theirs)).toBe(ours);
    expect(keptColour(theirs.toUpperCase(), "", ours)).toBe("");
  });

  it("takes the application's colour now where the operator left it alone, case and spaces aside", () => {
    expect(keptColour(ours, ` ${ours.toUpperCase()} `, theirs)).toBe(theirs);
  });
});

describe("a page background", () => {
  it("keeps the pages' text readable at 4.5:1, dark text on a light one, light text on a dark one", () => {
    expect(backgroundContrast("#f7f4ee", "light")).toEqual({ ratio: "16.2:1", readable: true });
    expect(backgroundContrast("#7a7a7a", "light").readable).toBe(false);
    expect(backgroundContrast("#101820", "dark").readable).toBe(true);
    expect(backgroundContrast("#f7f4ee", "dark").readable).toBe(false);
  });

  it("is Clavia's own where none is set, readable in its scheme", () => {
    expect(backgroundContrast(CLAVIA_GROUND.light, "light").readable).toBe(true);
    expect(backgroundContrast(CLAVIA_GROUND.dark, "dark").readable).toBe(true);
  });
});
