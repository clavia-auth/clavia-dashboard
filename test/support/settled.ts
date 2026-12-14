import { prerender } from "react-dom/static";

/**
 * The markup of a whole page once every Suspense boundary has resolved, as the browser ends up with it: a page's head
 * and the list it streams in, together. `renderToStaticMarkup` shows a pending boundary's fallback instead, so it can
 * see a page's head or its list, never both.
 */
export async function settledMarkup(element: React.ReactNode | Promise<React.ReactNode>): Promise<string> {
  const { prelude } = await prerender(await element);

  return new Response(prelude).text();
}

/** How many buttons a markup holds that read exactly `label`, whatever their attributes. */
export function buttonsNamed(markup: string, label: string): number {
  return [...markup.matchAll(/<button\b[^>]*>([^<]*)<\/button>/g)].filter((match) => match[1].trim() === label).length;
}
