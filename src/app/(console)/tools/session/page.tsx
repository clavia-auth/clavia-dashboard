import { CircleSlashIcon } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { DecodedToken } from "@/components/tools/decoded-token";
import { RevealToken } from "@/components/tools/reveal-token";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { revealAccessToken } from "./actions";
import { decodedSessionToken } from "./data";

export const metadata: Metadata = { title: "Session" };

export default async function SessionPage() {
  const decoded = await decodedSessionToken();

  return (
    <>
      <PageHeader
        title="Session"
        description="The access token this dashboard sends Clavia’s Management API on your behalf, decoded. It is refreshed a minute before it expires, so it may have changed since you last looked."
      />
      {decoded.kind === "invalid" ? (
        <Alert>
          <CircleSlashIcon aria-hidden />
          <AlertTitle>This token is not a JWT</AlertTitle>
          <AlertDescription>
            Clavia gave an opaque token, which only Clavia can read (its introspection endpoint says what it carries).
          </AlertDescription>
        </Alert>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Encoded</CardTitle>
              <CardDescription>The compact token, as the Management API receives it.</CardDescription>
            </CardHeader>
            <CardContent>
              <RevealToken reveal={revealAccessToken} />
            </CardContent>
          </Card>
          <DecodedToken
            decoded={decoded}
            signature={<p className="text-sm text-muted-foreground">Kept with the token until you reveal it.</p>}
          />
        </div>
      )}
    </>
  );
}
