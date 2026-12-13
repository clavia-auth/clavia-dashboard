import { InfoIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";

import { PageHeader } from "@/components/app/page-header";
import { RelativeTime } from "@/components/app/relative-time";
import { DecodedToken } from "@/components/tools/decoded-token";
import { RevealToken } from "@/components/tools/reveal-token";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { signedIn } from "@/server/operator";

import { revealAccessToken } from "./actions";
import { decodedSessionToken, type ManagementApiSettings, managementApiSettings } from "./data";

export const metadata: Metadata = { title: "Your session" };

export default async function SessionPage() {
  const [{ operator, signedInAt }, decoded, managementApi] = await Promise.all([
    signedIn(),
    decodedSessionToken(),
    managementApiSettings(),
  ]);
  const encoded = (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Encoded</CardTitle>
        <CardDescription>The token as the Management API receives it.</CardDescription>
      </CardHeader>
      <CardContent>
        <RevealToken reveal={revealAccessToken} />
      </CardContent>
    </Card>
  );

  return (
    <>
      <PageHeader
        title="Your session"
        description="The access token this dashboard sends Clavia’s Management API on your behalf. It is refreshed a minute before it expires, so it may have changed since you last looked."
      />
      <Card>
        <CardHeader>
          <CardTitle>This session</CardTitle>
          <CardDescription>What the dashboard knows of it, whatever the token’s form.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-x-6">
            <dt className="font-medium">Signed in as</dt>
            <dd className="min-w-0">
              {operator.displayName}
              <span className="block font-mono text-xs break-all text-muted-foreground">
                {operator.identity.subject}
              </span>
            </dd>
            {signedInAt === 0 ? null : (
              <>
                <dt className="font-medium">Signed in</dt>
                <dd>
                  <RelativeTime value={new Date(signedInAt).toISOString()} />
                </dd>
              </>
            )}
            <dt className="font-medium">Token format</dt>
            <dd>
              <TokenFormat settings={managementApi} />
            </dd>
            <dt className="font-medium">Scopes ({operator.scopes.length})</dt>
            <dd className="flex flex-wrap gap-1.5">
              {operator.scopes.map((scope) => (
                <Badge key={scope} variant="secondary" className="font-mono">
                  {scope}
                </Badge>
              ))}
            </dd>
          </dl>
        </CardContent>
      </Card>
      {decoded.kind === "invalid" ? (
        <>
          <Alert>
            <InfoIcon aria-hidden />
            <AlertTitle>This token is opaque, so there is nothing to decode</AlertTitle>
            <AlertDescription>
              <p>
                Only Clavia can read it: the Management API looks it up on every call. To read it here, set the
                Management API’s token format to JWT. The next token, after a refresh or a new sign-in, decodes on this
                page.
              </p>
              {managementApi === null ? null : (
                <Link
                  href={`/apis/${managementApi.id}` as Route}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Open the Management API’s settings
                </Link>
              )}
            </AlertDescription>
          </Alert>
          {encoded}
        </>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {encoded}
          <DecodedToken
            decoded={decoded}
            signature={<p className="text-sm text-muted-foreground">Kept with the token until you reveal it.</p>}
          />
        </div>
      )}
    </>
  );
}

function TokenFormat({ settings }: { settings: ManagementApiSettings | null }) {
  if (settings === null) {
    return <span className="text-muted-foreground">Unknown: the Management API’s settings could not be read.</span>;
  }

  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      {settings.format === "jwt" ? "JWT (RFC 9068)" : "Opaque"}
      <Link href={`/apis/${settings.id}` as Route} className="text-primary underline-offset-4 hover:underline">
        Change
        <span className="sr-only"> the Management API’s token format</span>
      </Link>
    </span>
  );
}
