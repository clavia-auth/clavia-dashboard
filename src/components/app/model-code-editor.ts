import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { Compartment, EditorState, type Extension, RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  lineNumbers,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";

import type { ModelProblem } from "@/core/authorization/model-language";

import { modelHighlights, problemMarks } from "./model-marks";

/**
 * The model editor itself, on CodeMirror 6: line numbers, undo, the standard keys, and the model coloured from its
 * tokens (`tokenizeModel`, the classes clavia.css gives each kind). Only the Model view loads it, with `import()`, so
 * the console's shared bundle never carries it. Tab indents; Escape then Tab leaves the editor, as CodeMirror
 * provides for anyone moving by keyboard.
 */

export type ModelEditorOptions = Readonly<{
  doc: string;
  /** The editor's accessible name. */
  label: string;
  /** The ids of what describes it: its help, or its error. */
  describedBy?: string;
  invalid?: boolean;
  readOnly: boolean;
  /** Whether the text is coloured as OpenFGA's modelling language; off for any other text (a stylesheet). */
  highlighted?: boolean;
  onChange: (text: string) => void;
}>;

export type ModelEditorHandle = Readonly<{
  /** Where the text is wrong, as the check found it: the line marked, the message under it. */
  setProblems: (problems: readonly ModelProblem[]) => void;
  setReadOnly: (readOnly: boolean) => void;
  setDescription: (describedBy: string | undefined, invalid: boolean) => void;
  /** Put this text in the editor, as when the model in force changes under it. */
  replace: (text: string) => void;
  focus: () => void;
  destroy: () => void;
}>;

const highlighting = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = highlight(view.state.doc.toString());
    }
    update(update: ViewUpdate) {
      if (update.docChanged) this.decorations = highlight(update.state.doc.toString());
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

function highlight(text: string): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (const { from, to, className } of modelHighlights(text)) {
    builder.add(from, to, Decoration.mark({ class: className }));
  }
  return builder.finish();
}

/** The message a refused line carries under it. Hidden from assistive technology: the field's error says it. */
class ProblemWidget extends WidgetType {
  constructor(readonly message: string) {
    super();
  }
  eq(other: ProblemWidget) {
    return other.message === this.message;
  }
  toDOM() {
    const element = document.createElement("div");
    element.className = "cl-code-problem";
    element.setAttribute("aria-hidden", "true");
    element.textContent = this.message;
    return element;
  }
}

const setProblems = StateEffect.define<readonly ModelProblem[]>();

/** A block widget must come from a state field, never a view plugin: the problems are kept here. */
const problems = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let next = value.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(setProblems)) next = problemDecorations(transaction.state, effect.value);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

function problemDecorations(state: EditorState, found: readonly ModelProblem[]): DecorationSet {
  const decorations = problemMarks(state.doc.toString(), found).flatMap(({ lineFrom, lineTo, from, to, message }) => [
    Decoration.line({ class: "cl-code-line-error" }).range(lineFrom),
    ...(to > from ? [Decoration.mark({ class: "cl-code-error" }).range(from, to)] : []),
    Decoration.widget({ widget: new ProblemWidget(message), block: true, side: 1 }).range(lineTo),
  ]);
  return Decoration.set(decorations, true);
}

const theme = EditorView.theme({
  "&": { color: "var(--ink)", backgroundColor: "var(--surface-sunken)" },
  ".cm-content": { caretColor: "var(--ink)", fontFamily: "var(--font-mono)" },
  ".cm-gutters": { backgroundColor: "var(--surface-sunken)", color: "var(--ink-muted)", border: "none" },
  "&.cm-focused .cm-cursor": { borderLeftColor: "var(--ink)" },
  ".cm-selectionBackground, ::selection": { backgroundColor: "var(--neutral-bg)" },
});

export function mountModelEditor(parent: HTMLElement, options: ModelEditorOptions): ModelEditorHandle {
  const editable = new Compartment();
  const attributes = new Compartment();
  const describe = (describedBy: string | undefined, invalid: boolean) =>
    EditorView.contentAttributes.of({
      "aria-label": options.label,
      "aria-multiline": "true",
      ...(describedBy === undefined ? {} : { "aria-describedby": describedBy }),
      ...(invalid ? { "aria-invalid": "true" } : {}),
    });
  const readOnly = (value: boolean): Extension => [EditorState.readOnly.of(value), EditorView.editable.of(!value)];

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: options.doc,
      extensions: [
        lineNumbers(),
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorState.tabSize.of(2),
        ...(options.highlighted === false ? [] : [highlighting]),
        problems,
        theme,
        editable.of(readOnly(options.readOnly)),
        attributes.of(describe(options.describedBy, options.invalid ?? false)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) options.onChange(update.state.doc.toString());
        }),
      ],
    }),
  });

  return {
    setProblems: (found) => view.dispatch({ effects: setProblems.of(found) }),
    setReadOnly: (value) => view.dispatch({ effects: editable.reconfigure(readOnly(value)) }),
    setDescription: (describedBy, invalid) =>
      view.dispatch({ effects: attributes.reconfigure(describe(describedBy, invalid)) }),
    replace: (text) => {
      if (text !== view.state.doc.toString()) {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
      }
    },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}
