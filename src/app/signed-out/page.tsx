import "@/components/shell/shell.css";

import type { Metadata } from "next";

import { buttonClass } from "@/components/clavia";
import { signedOutMessage } from "@/components/app/signed-out-messages";
import { ClaviaMark } from "@/components/shell/brand";

export const metadata: Metadata = { title: "Signed out" };

/** After sign-out, or a sign-in that was refused: what happened, in two sentences, and the way back in. */
export default async function SignedOutPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const message = signedOutMessage(reason);

  return (
    <main className="cl-signed-out">
      <div className="cl-signed-out-card">
        <ClaviaMark />
        <h1 className="cl-dialog-title">{message.title}</h1>
        <p className="cl-body-small">{message.description}</p>
        {/* A plain anchor: the route redirects off-site, and a <Link> would run it twice (a background fetch, then a navigation), each setting a new state cookie. */}
        <a href="/dashboard/auth/sign-in" className={buttonClass("primary")}>
          Sign in
        </a>
      </div>
    </main>
  );
}
