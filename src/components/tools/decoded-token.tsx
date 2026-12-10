import { cn } from "cn";
import { ShieldQuestionIcon } from "lucide-react";
import type { ReactNode } from "react";

import { RelativeTime } from "@/components/app/relative-time";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Claim, DecodedJwe, DecodedJws, Validity } from "@/core/jwt";

import { partColour } from "./encoded-token";

const VALIDITY: Record<Validity, { label: string; variant: "secondary" | "destructive" | "outline" } | null> = {
  valid: { label: "Valid now", variant: "secondary" },
  expired: { label: "Expired", variant: "destructive" },
  not_yet_valid: { label: "Not valid yet", variant: "outline" },
  unbounded: null,
};

/**
 * A decoded token: its header, its payload and what can be said of its signature, each as JSON and as a table
 * of what its claims mean. `signature` replaces the signature's own text, where a page keeps it back.
 */
export function DecodedToken({ decoded, signature }: { decoded: DecodedJws | DecodedJwe; signature?: ReactNode }) {
  const algorithm = typeof decoded.header.alg === "string" ? decoded.header.alg : null;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Part
        title="Header"
        description={decoded.kind === "jwe" ? "Encrypted (JWE): only the header can be read." : "How it is signed."}
        colour={partColour(0)}
        json={decoded.header}
        claims={decoded.headerClaims}
        label="parameter"
      />
      {decoded.kind === "jws" ? (
        <>
          <Part
            title="Payload"
            description="What the token claims."
            colour={partColour(1)}
            json={decoded.payload}
            claims={decoded.claims}
            label="claim"
            badge={VALIDITY[decoded.validity]}
          />
          <Card>
            <CardHeader>
              <CardTitle>Signature</CardTitle>
              <CardDescription>
                {algorithm === null || algorithm === "none"
                  ? "The token is not signed."
                  : `Made with ${algorithm}${typeof decoded.header.kid === "string" ? `, by the key ${decoded.header.kid}` : ""}.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {signature ?? (
                <code className={cn("font-mono text-sm break-all", partColour(2))}>
                  {decoded.parts.signature === "" ? "(empty)" : decoded.parts.signature}
                </code>
              )}
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <ShieldQuestionIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                Not verified. Decoding shows what a token claims; only its signature checked against the signer’s key
                shows that the claims are true.
              </p>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

function Part({
  title,
  description,
  colour,
  json,
  claims,
  label,
  badge = null,
}: {
  title: string;
  description: string;
  colour: string;
  json: unknown;
  claims: readonly Claim[];
  label: string;
  badge?: { label: string; variant: "secondary" | "destructive" | "outline" } | null;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className={colour}>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
        {badge === null ? null : (
          <CardAction>
            <Badge variant={badge.variant}>{badge.label}</Badge>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="json">
          <TabsList aria-label={`${title} as`}>
            <TabsTrigger value="json">JSON</TabsTrigger>
            <TabsTrigger value="claims" disabled={claims.length === 0}>
              {label === "claim" ? "Claims" : "Parameters"}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="json">
            <pre
              className={cn(
                "mt-2 overflow-x-auto rounded-lg bg-muted/50 p-3 font-mono text-sm leading-relaxed whitespace-pre-wrap break-all",
                colour,
              )}
            >
              {typeof json === "string" ? json : JSON.stringify(json, null, 2)}
            </pre>
          </TabsContent>
          <TabsContent value="claims">
            <Table className="mt-2">
              <TableHeader>
                <TableRow>
                  <TableHead className="capitalize">{label}</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead>Meaning</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {claims.map((claim) => (
                  <TableRow key={claim.name}>
                    <TableCell className="align-top font-mono text-xs">{claim.name}</TableCell>
                    <TableCell className="align-top font-mono text-xs break-all whitespace-normal">
                      {typeof claim.value === "string" ? claim.value : JSON.stringify(claim.value)}
                      {claim.time === null ? null : (
                        <RelativeTime
                          value={new Date(claim.time).toISOString()}
                          className="block font-sans text-muted-foreground"
                        />
                      )}
                    </TableCell>
                    <TableCell className="align-top whitespace-normal text-muted-foreground">
                      {claim.description ?? "Specific to the issuer"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
