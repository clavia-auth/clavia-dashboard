import type { ReactNode } from "react";
import { prerender } from "react-dom/static";

import { TooltipProvider } from "@/components/ui/tooltip";

/**
 * A page rendered whole, as the browser shows it once every part has streamed in: each async Server Component
 * awaited, each Suspense boundary holding its content rather than its fallback. React sends a part that arrives late
 * after the rest, with a script that moves it into place; that move is made here, so the markup reads in page order.
 * Entities are decoded where a test reads words.
 */
export async function renderWhole(node: ReactNode): Promise<string> {
  const { prelude } = await prerender(<TooltipProvider>{node}</TooltipProvider>);
  const decoder = new TextDecoder();
  const reader = prelude.getReader();
  let html = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += decoder.decode(value, { stream: true });
  }

  return inPlace(html)
    .replace(/<script>[\s\S]*?<\/script>/g, "")
    .replace(/<!--[$/!?&]*-->|<!-- -->/g, "")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
}

/** Each late part (`<div hidden id="S:n">`) put where its boundary's fallback stood (`<template id="B:n">`). */
function inPlace(html: string): string {
  let out = html;
  for (;;) {
    const late = /<div hidden id="S:(\d+)">/.exec(out);
    if (late === null) return out;
    const from = late.index + late[0].length;
    const until = balanced(out, from, "<div", "</div>");
    const part = out.slice(from, until);
    out = out.slice(0, late.index) + out.slice(until + "</div>".length);
    const opener = `<!--$?--><template id="B:${late[1]}"></template>`;
    const start = out.indexOf(opener);
    if (start === -1) continue;
    const end = balanced(out, start + opener.length, "<!--$", "<!--/$-->");
    out = out.slice(0, start) + part + out.slice(end + "<!--/$-->".length);
  }
}

/** Where the closer matching an opener just before `from` is, counting the openers and closers between. */
function balanced(html: string, from: number, open: string, close: string): number {
  let depth = 1;
  let at = from;
  for (;;) {
    const nextOpen = html.indexOf(open, at);
    const nextClose = html.indexOf(close, at);
    if (nextClose === -1) return html.length;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth++;
      at = nextOpen + open.length;
    } else {
      depth--;
      if (depth === 0) return nextClose;
      at = nextClose + close.length;
    }
  }
}
