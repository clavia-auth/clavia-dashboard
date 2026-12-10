"use client";

import { HammerIcon } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { CopyButton } from "@/components/app/copy-button";
import { SwitchField, TextField } from "@/components/app/form-fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { draftToken, keyKind, SIGNING_ALGORITHMS, type SigningAlgorithm, type TokenFields } from "@/core/jwt-builder";

import { TokenSigner } from "./sign-token";

const ALGORITHM_LABELS: Record<SigningAlgorithm, string> = {
  HS256: "HS256 (HMAC, SHA-256)",
  HS384: "HS384 (HMAC, SHA-384)",
  HS512: "HS512 (HMAC, SHA-512)",
  RS256: "RS256 (RSA, PKCS#1 v1.5)",
  PS256: "PS256 (RSA-PSS)",
  ES256: "ES256 (ECDSA, P-256)",
  none: "none (unsigned)",
};

/** `typ` values worth offering (RFC 7519 §5.1, RFC 9068 §2.1); the empty one leaves it out. */
const TYPES = [
  { value: "JWT", label: "JWT" },
  { value: "at+jwt", label: "at+jwt (access token, RFC 9068)" },
  { value: "", label: "None" },
] as const;

type Errors = Partial<Record<keyof TokenFields | "secret", string>>;

/**
 * A form for a token with the standard claims and OpenID Connect's, signed in the browser: with a secret typed
 * here, a key pair made for the occasion, or not at all. What it builds goes to `onBuilt`, the encoded token above.
 * No API that trusts Clavia accepts such a token: only Clavia's own keys sign those.
 */
export function TokenBuilder({ issuer, onBuilt }: { issuer: string; onBuilt: (token: string) => void }) {
  const [alg, setAlg] = useState<SigningAlgorithm>("HS256");
  const [typ, setTyp] = useState<string>("JWT");
  const [errors, setErrors] = useState<Errors>({});
  const [publicKey, setPublicKey] = useState<JsonWebKey | null>(null);
  const [pending, startTransition] = useTransition();
  const signer = useRef<TokenSigner | null>(null);
  const id = useId();
  const kind = keyKind(alg);

  const build = (form: FormData) => {
    const text = (name: string) => String(form.get(name) ?? "");
    const fields: TokenFields = {
      alg,
      typ,
      kid: text("kid"),
      iss: text("iss"),
      sub: text("sub"),
      aud: text("aud"),
      lifetime: text("lifetime"),
      scope: text("scope"),
      azp: text("azp"),
      nonce: text("nonce"),
      acr: text("acr"),
      amr: text("amr"),
      name: text("name"),
      email: text("email"),
      emailVerified: form.get("email_verified") === "on",
      notBeforeNow: form.get("nbf") === "on",
      authTimeNow: form.get("auth_time") === "on",
      withJti: form.get("jti") === "on",
      extra: text("extra"),
    };
    const secret = text("secret");
    const result = draftToken(fields, Date.now(), () => crypto.randomUUID());
    const found: Errors = result.ok ? {} : { ...result.errors };
    if (kind === "secret" && secret === "") {
      found.secret = "Type the secret to sign with.";
    }
    setErrors(found);
    if (!result.ok || Object.keys(found).length > 0) {
      return;
    }

    startTransition(async () => {
      try {
        signer.current ??= new TokenSigner();
        const signed = await signer.current.sign(result.draft, secret);
        setPublicKey(signed.publicKey);
        onBuilt(signed.token);
        toast.success("Token built.");
      } catch {
        toast.error("This browser could not sign the token.");
      }
    });
  };

  return (
    <Card className="min-w-0">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          build(new FormData(event.currentTarget));
        }}
        noValidate
      >
        <CardHeader>
          <CardTitle>Build a token</CardTitle>
          <CardDescription>
            Signed in your browser, with a secret you type or a key made here. Only Clavia’s own keys make tokens its
            APIs accept, so this one is for testing.
          </CardDescription>
        </CardHeader>
        <CardContent className="py-6">
          <fieldset disabled={pending}>
            <FieldGroup>
              <FieldSet>
                <FieldLegend>Header</FieldLegend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor={`${id}-alg`}>Algorithm (alg)</FieldLabel>
                    <Select
                      value={alg}
                      onValueChange={(value) => {
                        setAlg(value as SigningAlgorithm);
                        setPublicKey(null);
                      }}
                    >
                      <SelectTrigger id={`${id}-alg`} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SIGNING_ALGORITHMS.map((algorithm) => (
                          <SelectItem key={algorithm} value={algorithm}>
                            {ALGORITHM_LABELS[algorithm]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${id}-typ`}>Type (typ)</FieldLabel>
                    <Select
                      value={typ === "" ? "none" : typ}
                      onValueChange={(value) => setTyp(value === "none" ? "" : value)}
                    >
                      <SelectTrigger id={`${id}-typ`} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TYPES.map((type) => (
                          <SelectItem key={type.label} value={type.value === "" ? "none" : type.value}>
                            {type.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <TextField name="kid" label="Key ID (kid)" autoComplete="off" spellCheck={false} />
                  {kind === "secret" ? (
                    <TextField
                      name="secret"
                      label="Secret"
                      autoComplete="off"
                      spellCheck={false}
                      description={`At least ${alg.slice(2)} bits, ${String(Number(alg.slice(2)) / 8)} characters or more (RFC 7518 §3.2).`}
                      error={errors.secret}
                    />
                  ) : null}
                </div>
                {kind === "key_pair" ? (
                  <FieldDescription>
                    Signed with a key pair made in this page, kept while it stays open. Its public key shows below once
                    the token is built.
                  </FieldDescription>
                ) : null}
              </FieldSet>

              <FieldSet>
                <FieldLegend>Registered claims</FieldLegend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    name="iss"
                    label="Issuer (iss)"
                    defaultValue={issuer}
                    spellCheck={false}
                    error={errors.iss}
                  />
                  <TextField name="sub" label="Subject (sub)" spellCheck={false} />
                  <TextField
                    name="aud"
                    label="Audience (aud)"
                    placeholder="https://api.example/"
                    description="Several, separated by spaces or commas."
                    spellCheck={false}
                  />
                  <TextField
                    name="lifetime"
                    label="Expires in, minutes (exp)"
                    inputMode="numeric"
                    defaultValue="60"
                    description="Empty for a token that never expires."
                    error={errors.lifetime}
                  />
                </div>
                <SwitchField name="nbf" label="Not valid before now (nbf)" />
                <SwitchField name="jti" label="Unique identifier (jti)" description="A random UUID." defaultChecked />
              </FieldSet>

              <FieldSet>
                <FieldLegend>OpenID Connect</FieldLegend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField name="azp" label="Authorized party (azp)" spellCheck={false} />
                  <TextField name="scope" label="Scope" placeholder="openid profile email" spellCheck={false} />
                  <TextField name="nonce" label="Nonce" spellCheck={false} />
                  <TextField name="acr" label="Authentication context (acr)" spellCheck={false} />
                  <TextField
                    name="amr"
                    label="Authentication methods (amr)"
                    placeholder="pwd, otp"
                    description="RFC 8176 values, separated by spaces or commas."
                    spellCheck={false}
                  />
                  <TextField name="name" label="Name" />
                  <TextField name="email" label="Email" type="email" spellCheck={false} />
                </div>
                <SwitchField name="email_verified" label="Email verified (email_verified)" />
                <SwitchField name="auth_time" label="Signed in now (auth_time)" />
              </FieldSet>

              <Field data-invalid={errors.extra !== undefined ? true : undefined}>
                <FieldLabel htmlFor={`${id}-extra`}>More claims</FieldLabel>
                <Textarea
                  id={`${id}-extra`}
                  name="extra"
                  rows={3}
                  placeholder='{"roles": ["admin"], "tenant": "acme"}'
                  className="font-mono text-xs"
                  spellCheck={false}
                  aria-invalid={errors.extra !== undefined ? true : undefined}
                />
                <FieldDescription>
                  A JSON object, added last: a claim named here replaces the one above.
                </FieldDescription>
                {errors.extra !== undefined ? <FieldError>{errors.extra}</FieldError> : null}
              </Field>
            </FieldGroup>
          </fieldset>
        </CardContent>
        <CardFooter className="flex-col items-stretch gap-4 border-t">
          {publicKey === null || kind !== "key_pair" ? null : (
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Public key (JWK)</span>
                <CopyButton value={JSON.stringify(publicKey)} label="Copy the public key" />
              </div>
              <pre className="max-h-40 overflow-auto rounded-lg bg-muted/50 p-3 font-mono text-xs break-all whitespace-pre-wrap">
                {JSON.stringify(publicKey, null, 2)}
              </pre>
            </div>
          )}
          <Button type="submit" disabled={pending} className="self-end">
            {pending ? <Spinner /> : <HammerIcon aria-hidden />}
            Build token
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
