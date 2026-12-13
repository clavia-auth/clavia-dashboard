/**
 * Which of a page's tabs is the one open: the longest tab address the path is, or lies under. The first tab is
 * usually the thing's own address, which every other tab lies under, so the longest match is the right one.
 */
export function currentTab(pathname: string, hrefs: readonly string[]): string | null {
  const matching = hrefs.filter((href) => pathname === href || pathname.startsWith(`${href}/`));

  return matching.sort((a, b) => b.length - a.length)[0] ?? null;
}
