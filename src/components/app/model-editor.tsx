"use client";

import { useMemo, useRef, useState } from "react";
import { cn } from "cn";

import { Textarea } from "@/components/ui/textarea";

import { type ModelTokenKind, tokenizeModel } from "./model-syntax";

const COLOURS: Record<ModelTokenKind, string | undefined> = {
  keyword: "text-primary font-semibold",
  type: "text-gold-foreground",
  relation: "text-accent-foreground font-medium",
  condition: "text-gold-foreground italic",
  builtin: "text-primary",
  literal: "text-gold-foreground",
  comment: "text-muted-foreground italic",
  punctuation: "text-muted-foreground",
  plain: undefined,
};

/** The box both layers share, so the highlighted text sits exactly under the typed one. */
const LAYER = "col-start-1 row-start-1 min-w-0 px-2.5 py-2 font-mono text-xs leading-relaxed md:text-xs whitespace-pre";

/**
 * A textarea for a model in OpenFGA's modelling language, its keywords highlighted.
 * The textarea stays the real control (its value is submitted, read by assistive technologies,
 * edited natively); its text is transparent, over a copy of it in colour that follows its scroll.
 */
export function ModelEditor({
  defaultValue,
  className,
  ...props
}: Omit<React.ComponentProps<"textarea">, "value" | "defaultValue" | "children"> & { defaultValue: string }) {
  const [value, setValue] = useState(defaultValue);
  const highlight = useRef<HTMLPreElement>(null);
  const tokens = useMemo(() => tokenizeModel(value), [value]);

  const follow = (event: React.UIEvent<HTMLTextAreaElement>) => {
    if (highlight.current === null) return;
    highlight.current.scrollTop = event.currentTarget.scrollTop;
    highlight.current.scrollLeft = event.currentTarget.scrollLeft;
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      <pre
        ref={highlight}
        aria-hidden
        className={cn(
          LAYER,
          "pointer-events-none overflow-hidden rounded-lg border border-transparent text-foreground dark:bg-input/30",
        )}
      >
        {tokens.map((token, index) => (
          <span key={index} className={COLOURS[token.kind]}>
            {token.text}
          </span>
        ))}
        {/* A final newline needs a line under it, as the textarea gives it one. */}
        {value.endsWith("\n") || value === "" ? " " : null}
      </pre>
      <Textarea
        {...props}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          props.onChange?.(event);
        }}
        onScroll={(event) => {
          follow(event);
          props.onScroll?.(event);
        }}
        wrap="off"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        className={cn(
          LAYER,
          "relative resize-y bg-transparent text-transparent caret-foreground selection:bg-primary/20 selection:text-transparent dark:bg-transparent",
          className,
        )}
      />
    </div>
  );
}
