import type { Metadata } from "next";

import { type InspectorMode, TokenInspector } from "@/components/tools/token-inspector";
import { signedIn } from "@/server/operator";
import { site } from "@/server/site";

export const metadata: Metadata = { title: "Token inspector" };

/** Read a JSON Web Token, or build one for a test: both in the browser alone. `?mode=build` opens the builder. */
export default async function TokenInspectorPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  await signedIn();
  const { mode } = await searchParams;
  const initialMode: InspectorMode = mode === "build" ? "build" : "read";

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Token inspector</h1>
          <p className="cl-head-desc">
            Paste a JSON Web Token to read it, or build one for a test. Everything happens in your browser; nothing is
            sent, and no signature is checked here.
          </p>
        </div>
      </div>
      {/* The issuer as Clavia’s discovery document states it, with no trailing slash: the builder's default iss. */}
      <TokenInspector issuer={(await site()).issuer.href.replace(/\/+$/, "")} initialMode={initialMode} />
    </>
  );
}
