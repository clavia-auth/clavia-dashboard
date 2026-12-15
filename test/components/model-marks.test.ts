import { describe, expect, it } from "vitest";

import { modelHighlights, problemMarks } from "@/components/app/model-marks";
import { problemsSentence } from "@/core/authorization/model-language";

const MODEL = "model\n  schema 1.1\ntype user\ntype document\n  relations\n    define viewer: [user";

describe("modelHighlights", () => {
  it("marks each token by its offsets, with its kind's class", () => {
    const text = "type user\n";
    const marks = modelHighlights(text).map(({ from, to, className }) => [text.slice(from, to), className]);

    expect(marks).toEqual([
      ["type", "cl-code-keyword"],
      ["user", "cl-code-type"],
    ]);
  });

  it("covers the version and a reference where the canvas colours them", () => {
    const text = "model\n  schema 1.1\ntype report\n  relations\n    define viewer: [role#member]\n";
    const byClass = (className: string) =>
      modelHighlights(text)
        .filter((mark) => mark.className === className)
        .map(({ from, to }) => text.slice(from, to));

    expect(byClass("cl-code-version")).toEqual(["1.1"]);
    expect(byClass("cl-code-reference")).toEqual(["role#member"]);
    expect(byClass("cl-code-relation")).toEqual(["viewer"]);
  });
});

describe("problemMarks", () => {
  it("points at the line a problem names: the line marked, the word at its column, the message under it", () => {
    const [mark, ...others] = problemMarks(MODEL, [{ line: 6, column: 12, message: "Mismatched input." }]);

    expect(others).toEqual([]);
    expect(MODEL.slice(mark!.lineFrom, mark!.lineTo)).toBe("    define viewer: [user");
    expect(MODEL.slice(mark!.from, mark!.to)).toBe("viewer");
    expect(mark!.message).toBe("Mismatched input.");
  });

  it("marks a line once, in order, and leaves out what points nowhere in the text", () => {
    const marks = problemMarks(MODEL, [
      { line: 6, column: 26, message: "Second." },
      { line: 3, column: 1, message: "First." },
      { line: 6, column: 1, message: "Same line." },
      { line: 40, column: 1, message: "Past the end." },
      { line: null, column: null, message: "Nowhere." },
    ]);

    expect(marks.map((mark) => mark.message)).toEqual(["First.", "Second."]);
    // A column past the line's end points at its end: nothing to underline, the line still marked.
    expect(marks[1]!.from).toBe(marks[1]!.to);
  });
});

describe("problemsSentence", () => {
  it("says where the first problem is, and how many more there are", () => {
    expect(
      problemsSentence([
        { line: 6, column: 24, message: "Missing ']'." },
        { line: 7, column: 1, message: "Extraneous input." },
      ]),
    ).toBe("Line 6, column 24: Missing ']'. (and 1 more)");
    expect(problemsSentence([{ line: null, column: null, message: "The model cannot be read." }])).toBe(
      "The model cannot be read.",
    );
    expect(problemsSentence([])).toBeUndefined();
  });
});
