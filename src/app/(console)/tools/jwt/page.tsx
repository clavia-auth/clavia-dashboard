import type { Route } from "next";
import { permanentRedirect } from "next/navigation";

/** The page's old address, from when it was named for decoding JWTs: the Token inspector now, its mode kept. */
export default async function JwtPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;

  permanentRedirect((mode === "build" ? "/tools/token-inspector?mode=build" : "/tools/token-inspector") as Route);
}
