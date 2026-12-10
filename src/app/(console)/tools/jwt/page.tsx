import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { JwtDebugger } from "@/components/tools/jwt-debugger";
import { signedIn } from "@/server/operator";

export const metadata: Metadata = { title: "JWT" };

export default async function JwtPage() {
  await signedIn();

  return (
    <>
      <PageHeader
        title="JWT"
        description="Paste a JSON Web Token to read its header, its payload and its signature. Decoding happens in your browser, and checks no signature."
      />
      <JwtDebugger />
    </>
  );
}
