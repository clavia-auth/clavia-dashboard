"use client";

import { useActionState, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  DEFAULT_CONTENT_ENCRYPTION,
  REQUEST_OBJECT_CONTENT_ENCRYPTIONS,
  REQUEST_OBJECT_ENCRYPTION_ALGORITHMS,
} from "@/core/client-keys";
import type { RequestObjectEncryptionAlg, RequestObjectEncryptionEnc } from "@/core/management/schemas";
import { fieldError, IDLE } from "@/server/action-state";

import { saveRequestEncryption } from "../../actions";

/**
 * What the application encrypts its authorization requests with, when it encrypts them to Clavia (RFC 9101 §6.1;
 * OpenID Connect Dynamic Client Registration §2): any way Clavia accepts, or one algorithm and one content encryption,
 * the content encryption only beside an algorithm. Clavia refuses an encrypted request made any other way.
 */
export function EncryptionForm({
  clientId,
  algorithm,
  encryption,
  editable,
}: {
  clientId: string;
  algorithm: RequestObjectEncryptionAlg | null;
  encryption: RequestObjectEncryptionEnc | null;
  editable: boolean;
}) {
  const [state, submit, saving] = useActionState(saveRequestEncryption.bind(null, clientId), IDLE);
  const [chosen, setChosen] = useState<string>(algorithm ?? "any");
  useActionFeedback(state);
  const declared = chosen !== "any";

  return (
    <Card>
      <form action={submit}>
        <CardHeader>
          <CardTitle>Encrypted requests</CardTitle>
          <CardDescription>
            An application may encrypt its signed requests to Clavia&apos;s encryption key, so that only Clavia reads
            them, the browser&apos;s address bar included. Declaring how it encrypts them makes Clavia refuse any other
            way.
          </CardDescription>
        </CardHeader>
        <CardContent className="py-6">
          <fieldset disabled={!editable || saving}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="request-object-encryption-alg">Encryption algorithm</FieldLabel>
                <Select name="request_object_encryption_alg" value={chosen} onValueChange={setChosen}>
                  <SelectTrigger id="request-object-encryption-alg" className="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any Clavia accepts</SelectItem>
                    {REQUEST_OBJECT_ENCRYPTION_ALGORITHMS.map((alg) => (
                      <SelectItem key={alg} value={alg}>
                        {alg}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>
                  How it encrypts each request&apos;s content key to Clavia&apos;s key.
                </FieldDescription>
                <FieldError>{fieldError(state, "request_object_encryption_alg")}</FieldError>
              </Field>
              <Field data-disabled={!declared || undefined}>
                <FieldLabel htmlFor="request-object-encryption-enc">Content encryption</FieldLabel>
                <Select
                  name="request_object_encryption_enc"
                  defaultValue={encryption ?? "default"}
                  disabled={!declared}
                >
                  <SelectTrigger id="request-object-encryption-enc" className="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">{DEFAULT_CONTENT_ENCRYPTION} (the default)</SelectItem>
                    {REQUEST_OBJECT_CONTENT_ENCRYPTIONS.map((enc) => (
                      <SelectItem key={enc} value={enc}>
                        {enc}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>
                  {declared
                    ? `Left as the default, it must use ${DEFAULT_CONTENT_ENCRYPTION}, as OpenID Connect registration says.`
                    : "Choose an algorithm first: a content encryption goes with one."}
                </FieldDescription>
                <FieldError>{fieldError(state, "request_object_encryption_enc")}</FieldError>
              </Field>
            </FieldGroup>
          </fieldset>
        </CardContent>
        {editable ? (
          <CardFooter className="border-t">
            <Button type="submit" disabled={saving}>
              {saving ? <Spinner /> : null}
              Save encryption
            </Button>
          </CardFooter>
        ) : null}
      </form>
    </Card>
  );
}
