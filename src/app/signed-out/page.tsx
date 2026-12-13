import type { Metadata } from "next";

import { ClaviaMark } from "@/components/shell/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { signedOutMessage } from "@/components/app/signed-out-messages";

export const metadata: Metadata = { title: "Signed out" };

export default async function SignedOutPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const message = signedOutMessage(reason);

  return (
    <main className="grid min-h-svh place-items-center bg-[radial-gradient(60rem_30rem_at_50%_-10rem,color-mix(in_oklch,var(--brand)_18%,transparent),transparent_70%)] p-6">
      <Card className="w-full max-w-sm text-center">
        <CardHeader className="items-center">
          <ClaviaMark className="mx-auto mb-2 size-12" />
          <CardTitle className="text-xl">{message.title}</CardTitle>
          <CardDescription>{message.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            {/* A plain anchor: the route redirects off-site, and a <Link> would run it twice (a background fetch, then a navigation), each setting a new state cookie. */}
            <a href="/dashboard/auth/sign-in">Sign in</a>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
