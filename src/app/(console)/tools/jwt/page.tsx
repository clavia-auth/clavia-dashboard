import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { JwtDebugger } from "@/components/tools/jwt-debugger";
import { config } from "@/server/config";
import { signedIn } from "@/server/operator";

export const metadata: Metadata = { title: "Token inspector" };

export default async function JwtPage() {
  await signedIn();

  return (
    <>
      <PageHeader
        title="Token inspector"
        description="Paste a JSON Web Token to read its header, its payload and its signature, or build one. Everything happens in your browser, and no signature is checked."
      />
      {/* The issuer as Clavia’s discovery document states it, with no trailing slash. */}
      <JwtDebugger issuer={config().issuer.href.replace(/\/+$/, "")} />
    </>
  );
}
