import type { ModelProblem } from "@/core/authorization/model-language";

import { tokenClass, tokenizeModel } from "./model-syntax";

/**
 * Where the editor colours a model and marks its problems, as offsets in its text: apart from CodeMirror, so the
 * rules are tested without a browser.
 */

export type Highlight = Readonly<{ from: number; to: number; className: string }>;

/** Each token but plain text, by its offsets, with the class its kind is coloured with. */
export function modelHighlights(text: string): Highlight[] {
  const highlights: Highlight[] = [];
  let at = 0;
  for (const token of tokenizeModel(text)) {
    const className = tokenClass(token.kind);
    if (className !== null && token.text !== "") {
      highlights.push({ from: at, to: at + token.text.length, className });
    }
    at += token.text.length;
  }
  return highlights;
}

export type ProblemMark = Readonly<{
  /** The line's first and last offsets: the line is marked, and the message goes under it. */
  lineFrom: number;
  lineTo: number;
  /** What the problem points at on the line: the word at its column, or the character there. */
  from: number;
  to: number;
  message: string;
}>;

/**
 * The problems that point at a line of the text, as marks: one per line (the first problem on it), in the text's
 * order. A problem with no line, or a line the text no longer has, is the field's error alone.
 */
export function problemMarks(text: string, problems: readonly ModelProblem[]): ProblemMark[] {
  const lines = text.split("\n");
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.length + 1;
  }

  const marks = new Map<number, ProblemMark>();
  for (const problem of problems) {
    if (problem.line === null || problem.line < 1 || problem.line > lines.length || marks.has(problem.line)) {
      continue;
    }
    const line = lines[problem.line - 1]!;
    const lineFrom = starts[problem.line - 1]!;
    const column = Math.min(Math.max((problem.column ?? 1) - 1, 0), line.length);
    const word = /^[\w-]+|^\S/.exec(line.slice(column))?.[0] ?? "";
    marks.set(problem.line, {
      lineFrom,
      lineTo: lineFrom + line.length,
      from: lineFrom + column,
      to: lineFrom + column + word.length,
      message: problem.message,
    });
  }

  return [...marks.entries()].sort(([a], [b]) => a - b).map(([, mark]) => mark);
}
