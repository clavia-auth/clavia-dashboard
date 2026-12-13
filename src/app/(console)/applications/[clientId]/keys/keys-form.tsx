"use client";

import { KeyRoundIcon } from "lucide-react";
import { useActionState, useState } from "react";

import { SwitchField } from "@/components/app/form-fields";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { keyType, readPastedKeys, REQUEST_OBJECT_ALGORITHMS } from "@/core/client-keys";
import type {
  ClientJwks,
  RequestObjectEncryptionAlg,
  RequestObjectEncryptionEnc,
  RequestObjectSigningAlg,
} from "@/core/management/schemas";
import { fieldError, IDLE } from "@/server/action-state";

import { saveKeys, saveSignedRequests } from "../../actions";
import { EncryptionForm } from "./encryption-form";

type Source = "keys" | "url" | "none";

const SOURCES: readonly { value: Source; label: string; description: string }[] = [
  { value: "keys", label: "Registered here", description: "Paste its public keys. Replacing them is how it rotates." },
  {
    value: "url",
    label: "Published at a URL",
    description: "Clavia reads them there, keeps them an hour, and reads them again for a key it has not seen.",
  },
  { value: "none", label: "None", description: "It signs nothing, and cannot be required to." },
];

/**
 * Where the application's public keys are, and how its signed requests are held: Clavia verifies each request
 * object it sends with them, and refuses any it does not sign once that is required. Clavia decides what it
 * takes; this form only refuses a private key before it leaves the browser.
 */
export function KeysForm({
  clientId,
  jwks,
  jwksUri,
  algorithm,
  requireSigned,
  encryptionAlgorithm,
  contentEncryption,
  requirePushed,
  editable,
  dashboard,
}: {
  clientId: string;
  jwks: ClientJwks | null;
  jwksUri: string | null;
  algorithm: RequestObjectSigningAlg | null;
  requireSigned: boolean;
  encryptionAlgorithm: RequestObjectEncryptionAlg | null;
  contentEncryption: RequestObjectEncryptionEnc | null;
  requirePushed: boolean;
  editable: boolean;
  dashboard: boolean;
}) {
  const current: Source = jwks !== null ? "keys" : jwksUri !== null ? "url" : "none";
  const [source, setSource] = useState<Source>(current);
  const [pasted, setPasted] = useState("");
  const [keysState, submitKeys, savingKeys] = useActionState(saveKeys.bind(null, clientId), IDLE);
  const [signedState, submitSigned, savingSigned] = useActionState(saveSignedRequests.bind(null, clientId), IDLE);
  useActionFeedback(keysState, () => setPasted(""));
  useActionFeedback(signedState);
  // Said as it is typed: a private key is refused here, never sent.
  const leaked = source === "keys" && pasted.trim() !== "" ? readPastedKeys(pasted) : null;
  const warning = leaked !== null && !leaked.ok && leaked.reason === "private" ? leaked.message : undefined;
  const hasKeys = current !== "none";

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <form action={submitKeys}>
          <CardHeader>
            <CardTitle>Keys</CardTitle>
            <CardDescription>
              The public keys its authorization requests are signed with (RFC 9101): RSA of at least 2048 bits, EC on
              P-256 or Ed25519, one to ten. Never a private key.
            </CardDescription>
          </CardHeader>
          <CardContent className="py-6">
            <fieldset disabled={!editable || savingKeys}>
              <FieldGroup>
                {jwks !== null ? <KeyTable jwks={jwks} keyErrors={keysState} /> : null}
                {jwksUri !== null ? (
                  <p className="text-sm">
                    Read from <span className="font-mono break-all">{jwksUri}</span>
                  </p>
                ) : null}
                {editable ? (
                  <FieldSet>
                    <FieldLegend variant="label">Where they are</FieldLegend>
                    <RadioGroup
                      name="source"
                      value={source}
                      onValueChange={(value) => setSource(value as Source)}
                      className="gap-3"
                    >
                      {SOURCES.map((option) => (
                        <Field key={option.value} orientation="horizontal">
                          <RadioGroupItem id={`source-${option.value}`} value={option.value} />
                          <FieldContent>
                            <FieldLabel htmlFor={`source-${option.value}`} className="font-normal">
                              {option.label}
                            </FieldLabel>
                            <FieldDescription>{option.description}</FieldDescription>
                          </FieldContent>
                        </Field>
                      ))}
                    </RadioGroup>
                    {/* Clavia refuses to take the keys of an application that must sign, and says so there. */}
                    <FieldError>{fieldError(keysState, "require_signed_request_object")}</FieldError>
                  </FieldSet>
                ) : null}
                {editable && source === "keys" ? (
                  <Field data-invalid={(warning ?? fieldError(keysState, "jwks")) !== undefined || undefined}>
                    <FieldLabel htmlFor="jwks">{jwks === null ? "Its keys" : "Replace its keys"}</FieldLabel>
                    <Textarea
                      id="jwks"
                      name="jwks"
                      rows={6}
                      value={pasted}
                      onChange={(event) => setPasted(event.target.value)}
                      placeholder='{"keys": [{"kty": "EC", "crv": "P-256", "kid": "…", "x": "…", "y": "…"}]}'
                      className="font-mono text-xs"
                      spellCheck={false}
                      aria-invalid={(warning ?? fieldError(keysState, "jwks")) !== undefined || undefined}
                    />
                    <FieldDescription>A JWK Set, or one key. Each key replaces the set saved before.</FieldDescription>
                    <FieldError>{warning ?? fieldError(keysState, "jwks")}</FieldError>
                  </Field>
                ) : null}
                {editable && source === "url" ? (
                  <Field data-invalid={fieldError(keysState, "jwks_uri") !== undefined || undefined}>
                    <FieldLabel htmlFor="jwks-uri">Key set URL</FieldLabel>
                    <Input
                      id="jwks-uri"
                      name="jwks_uri"
                      type="url"
                      defaultValue={jwksUri ?? ""}
                      placeholder="https://app.example.com/.well-known/jwks.json"
                      className="font-mono"
                      aria-invalid={fieldError(keysState, "jwks_uri") !== undefined || undefined}
                    />
                    <FieldDescription>
                      An https URL on a public address, serving a JWK Set of at most 64 KiB.
                    </FieldDescription>
                    <FieldError>{fieldError(keysState, "jwks_uri")}</FieldError>
                  </Field>
                ) : null}
                {editable && source === "none" && requireSigned ? (
                  <p className="text-destructive text-sm">
                    It must sign its requests: switch that off below before removing its keys.
                  </p>
                ) : null}
              </FieldGroup>
            </fieldset>
          </CardContent>
          {editable ? (
            <CardFooter className="border-t">
              <Button type="submit" disabled={savingKeys || warning !== undefined || (source === "none" && !hasKeys)}>
                {savingKeys ? <Spinner /> : null}
                {source === "none" ? "Remove its keys" : "Save keys"}
              </Button>
            </CardFooter>
          ) : null}
        </form>
      </Card>

      <Card>
        <form action={submitSigned}>
          <CardHeader>
            <CardTitle>Signed requests</CardTitle>
            <CardDescription>
              How Clavia holds the request objects it sends: signed with one algorithm, and required or not.
              {requirePushed ? " It pushes its requests, so a signed one goes to /oauth2/par." : null}
            </CardDescription>
          </CardHeader>
          <CardContent className="py-6">
            <fieldset disabled={!editable || savingSigned}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="request-object-signing-alg">Algorithm</FieldLabel>
                  <Select name="request_object_signing_alg" defaultValue={algorithm ?? "any"}>
                    <SelectTrigger id="request-object-signing-alg" className="w-56">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="any">Any its keys suit</SelectItem>
                      {REQUEST_OBJECT_ALGORITHMS.map((alg) => (
                        <SelectItem key={alg} value={alg}>
                          {alg}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>
                    Pinning one stops a key being used under another. A key must suit it.
                  </FieldDescription>
                  <FieldError>{fieldError(signedState, "request_object_signing_alg")}</FieldError>
                </Field>
                <SwitchField
                  name="require_signed_request_object"
                  label="Require signed requests"
                  description={
                    dashboard
                      ? "This is the dashboard's own application. It does not sign its requests, so requiring it would lock every operator out."
                      : hasKeys
                        ? "Any request it does not sign is refused, at /oauth2/par and /oauth2/authorize. A signed request stays signed through sign-in and consent."
                        : "Register its keys first: Clavia needs them to verify what it signs."
                  }
                  defaultChecked={requireSigned}
                  disabled={dashboard || !hasKeys}
                  error={fieldError(signedState, "require_signed_request_object")}
                />
              </FieldGroup>
            </fieldset>
          </CardContent>
          {editable ? (
            <CardFooter className="border-t">
              <Button type="submit" disabled={savingSigned}>
                {savingSigned ? <Spinner /> : null}
                Save
              </Button>
            </CardFooter>
          ) : null}
        </form>
      </Card>

      <EncryptionForm
        clientId={clientId}
        algorithm={encryptionAlgorithm}
        encryption={contentEncryption}
        editable={editable}
      />
    </div>
  );
}

/** The keys as Clavia keeps them, each with the refusal Clavia gave it, if any. */
function KeyTable({ jwks, keyErrors }: { jwks: ClientJwks; keyErrors: Parameters<typeof fieldError>[0] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Key ID</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Algorithm</TableHead>
          <TableHead>Use</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {jwks.keys.map((key, index) => (
          <TableRow key={key.kid ?? index}>
            <TableCell className="font-mono text-xs">
              <span className="inline-flex items-center gap-1.5">
                <KeyRoundIcon className="text-muted-foreground size-3.5" aria-hidden />
                {key.kid ?? <span className="text-muted-foreground">none</span>}
              </span>
              {fieldError(keyErrors, `jwks/keys/${index}`) !== undefined ? (
                <span className="text-destructive block">{fieldError(keyErrors, `jwks/keys/${index}`)}</span>
              ) : null}
            </TableCell>
            <TableCell>{keyType(key)}</TableCell>
            <TableCell>{key.alg ?? <span className="text-muted-foreground">any it suits</span>}</TableCell>
            <TableCell>
              {key.use === "sig" ? "Signing" : <span className="text-muted-foreground">unstated</span>}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
