/**
 * The pieces of a model written in OpenFGA's modelling language, for highlighting it as it is typed.
 * This is a lexer, not a parser: it never refuses a text, and a model half written still reads well.
 * The syntax itself is checked on the server (`modelLanguage()`), with OpenFGA's own grammar.
 */

export type ModelTokenKind =
  | "keyword" // model, schema, type, relations, define, condition, or, and, but not, from, with…
  | "type" // a type's name, where it is declared
  | "relation" // a relation's name, where it is defined or where an expression names it
  | "reference" // a type a relation admits, inside `[…]`: `user`, `role#member`, `user:*`
  | "version" // the schema version, after `schema`
  | "condition" // a condition's name, where it is declared or after `with`
  | "builtin" // a parameter's type: string, int, map<any>…
  | "literal" // a number or a string in a condition
  | "comment"
  | "punctuation"
  | "plain";

export interface ModelToken {
  kind: ModelTokenKind;
  text: string;
}

/** The class a kind of token is coloured with (clavia.css, from the design system's tokens); none for plain text. */
export function tokenClass(kind: ModelTokenKind): string | null {
  return kind === "plain" ? null : `cl-code-${kind}`;
}

const KEYWORDS = new Set([
  "model",
  "schema",
  "module",
  "extend",
  "type",
  "relations",
  "define",
  "condition",
  "or",
  "and",
  "but",
  "not",
  "from",
  "with",
]);

const BUILTINS = new Set([
  "any",
  "bool",
  "string",
  "int",
  "uint",
  "double",
  "duration",
  "timestamp",
  "ipaddress",
  "map",
  "list",
]);

/** The kind of the name a keyword announces. */
const ANNOUNCES: Partial<Record<string, ModelTokenKind>> = {
  type: "type",
  extend: "type",
  define: "relation",
  condition: "condition",
  with: "condition",
};

const PATTERN =
  /(\s+)|(#.*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(\d+(?:\.\d+)*)|([A-Za-z_][\w-]*)|([[\](){}<>:,#*.|&!=+\-/%?])|(.)/gy;

/** A type reference inside `[…]`, whole: a type, with the relation of a userset or the wildcard. */
const REFERENCE = /[A-Za-z_][\w-]*(?:#[A-Za-z_][\w-]*|:\*)?/y;

/** Splits a model into tokens whose texts, joined, give the model back unchanged. */
export function tokenizeModel(source: string): ModelToken[] {
  const tokens: ModelToken[] = [];
  let announced: ModelTokenKind | null = null;
  let brackets = 0; // inside `[…]`, a name is a type reference
  let parens = 0; // inside a condition's `(…)`, a word after `:` is a parameter's type
  let afterHash = false;
  let afterSchema = false; // the number after `schema` is the version
  let defining = false; // on a `define` line, a name outside `[…]` is a relation
  let previous: ModelToken | undefined;

  const push = (kind: ModelTokenKind, text: string) => {
    const last = tokens.at(-1);
    if (last !== undefined && last.kind === kind && (kind === "plain" || kind === "punctuation")) {
      last.text += text;
    } else {
      tokens.push({ kind, text });
    }
    if (kind !== "plain" || text.trim() !== "") previous = tokens.at(-1);
  };

  PATTERN.lastIndex = 0;
  for (let match = PATTERN.exec(source); match !== null; match = PATTERN.exec(source)) {
    const [, space, comment, string, number, word, punctuation] = match as (string | undefined)[];
    const text = match[0];

    if (space !== undefined) {
      if (text.includes("\n")) {
        defining = false;
        afterSchema = false;
      }
      push("plain", text);
      continue;
    }
    if (comment !== undefined) {
      const start = match.index === 0 || /\s/.test(source[match.index - 1]);
      if (start) {
        push("comment", text);
        continue;
      }
      push("punctuation", "#");
      afterHash = true;
      PATTERN.lastIndex = match.index + 1;
      continue;
    }
    if (string !== undefined || number !== undefined) {
      push(afterSchema && number !== undefined ? "version" : "literal", text);
      afterSchema = false;
      announced = null;
      continue;
    }
    if (word !== undefined) {
      if (afterHash) {
        push("relation", word);
        afterHash = false;
      } else if (announced !== null) {
        push(announced, word);
        announced = null;
      } else if (KEYWORDS.has(word) && !(brackets > 0 && word !== "with")) {
        push("keyword", word);
        announced = ANNOUNCES[word] ?? null;
        if (word === "define") defining = true;
        if (word === "schema") afterSchema = true;
      } else if (BUILTINS.has(word) && (parens > 0 || previous?.text.endsWith("<"))) {
        push("builtin", word);
      } else if (brackets > 0) {
        REFERENCE.lastIndex = match.index;
        const reference = REFERENCE.exec(source)?.[0] ?? word;
        push("reference", reference);
        PATTERN.lastIndex = match.index + reference.length;
      } else if (defining) {
        push("relation", word);
      } else {
        push("plain", word);
      }
      continue;
    }
    if (punctuation !== undefined) {
      if (text === "[") brackets += 1;
      if (text === "]") brackets = Math.max(0, brackets - 1);
      if (text === "(") parens += 1;
      if (text === ")") parens = Math.max(0, parens - 1);
      if (text === "#") afterHash = true;
      push("punctuation", text);
      continue;
    }
    push("plain", text);
  }
  return tokens;
}

/** A model's lines, each with its tokens: for reading a model that is not edited (a version's), numbered. */
export function tokenizeLines(source: string): ModelToken[][] {
  const lines: ModelToken[][] = [[]];
  for (const token of tokenizeModel(source)) {
    token.text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part !== "") lines.at(-1)!.push({ kind: token.kind, text: part });
    });
  }
  if (source.endsWith("\n")) lines.pop();
  return lines;
}
