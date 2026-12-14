import type { Route } from "next";
import { permanentRedirect } from "next/navigation";

/** The section's old address, from when it was named for the tokens: Self-registration now, its search kept. */
export default async function InitialAccessTokensPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q, page } = await searchParams;
  const query = new URLSearchParams();
  if (typeof q === "string" && q !== "") query.set("q", q);
  if (typeof page === "string" && page !== "") query.set("page", page);
  const qs = query.toString();

  permanentRedirect((qs === "" ? "/self-registration" : `/self-registration?${qs}`) as Route);
}
