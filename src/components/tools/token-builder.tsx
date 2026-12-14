"use client";

import { useRef, useState, useTransition } from "react";

import { Button, Card, Field, Switch } from "@/components/clavia";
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

/** A token the builder made, and the public half of the key pair that signed it, when one did. */
export type BuiltToken = Readonly<{ token: string; publicKey: JsonWebKey | null }>;

/**
 * A form for a token with the standard claims and OpenID Connect's, signed in the browser: with a secret typed
 * here, a key pair made for the occasion, or not at all. What it builds goes to `onBuilt`. No API that trusts Clavia
 * accepts such a token: only Clavia's own keys sign those.
 */
export function TokenBuilder({ issuer, onBuilt }: { issuer: string; onBuilt: (built: BuiltToken) => void }) {
  const [alg, setAlg] = useState<SigningAlgorithm>("HS256");
  const [typ, setTyp] = useState<string>("JWT");
  const [errors, setErrors] = useState<Errors>({});
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const signer = useRef<TokenSigner | null>(null);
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
    setFailed(false);
    if (!result.ok || Object.keys(found).length > 0) {
      return;
    }

    startTransition(async () => {
      try {
        signer.current ??= new TokenSigner();
        onBuilt(await signer.current.sign(result.draft, secret));
      } catch {
        setFailed(true);
      }
    });
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        build(new FormData(event.currentTarget));
      }}
      noValidate
      className="cl-stack"
    >
      <fieldset className="cl-fieldset cl-stack" disabled={pending}>
        <Card
          title="Header"
          description="Signed in your browser, with a secret you type or a key made here. Only Clavia’s own keys make tokens its APIs accept, so this one is for testing."
        >
          <div className="cl-row">
            <Field label="Algorithm (alg)">
              <select
                className="cl-select"
                value={alg}
                onChange={(event) => setAlg(event.target.value as SigningAlgorithm)}
              >
                {SIGNING_ALGORITHMS.map((algorithm) => (
                  <option key={algorithm} value={algorithm}>
                    {ALGORITHM_LABELS[algorithm]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Type (typ)">
              <select className="cl-select" value={typ} onChange={(event) => setTyp(event.target.value)}>
                {TYPES.map((type) => (
                  <option key={type.label} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Key ID (kid)" optional>
              <input className="cl-input" name="kid" autoComplete="off" spellCheck={false} />
            </Field>
            {kind === "secret" ? (
              <Field
                label="Secret"
                help={`At least ${alg.slice(2)} bits, ${String(Number(alg.slice(2)) / 8)} characters or more (RFC 7518 §3.2).`}
                error={errors.secret}
              >
                <input className="cl-input" name="secret" autoComplete="off" spellCheck={false} />
              </Field>
            ) : null}
          </div>
          {kind === "key_pair" ? (
            <p className="cl-field-help">
              Signed with a key pair made in this page, kept while it stays open. Its public key shows with the token.
            </p>
          ) : null}
        </Card>

        <Card title="Registered claims">
          <div className="cl-row">
            <Field label="Issuer (iss)" error={errors.iss}>
              <input className="cl-input" name="iss" defaultValue={issuer} spellCheck={false} />
            </Field>
            <Field label="Subject (sub)" optional>
              <input className="cl-input" name="sub" spellCheck={false} />
            </Field>
            <Field label="Audience (aud)" optional help="Several, separated by spaces or commas.">
              <input className="cl-input" name="aud" placeholder="https://api.example/" spellCheck={false} />
            </Field>
            <Field
              label="Expires in, minutes (exp)"
              help="Empty for a token that never expires."
              error={errors.lifetime}
            >
              <input className="cl-input" name="lifetime" inputMode="numeric" defaultValue="60" />
            </Field>
          </div>
          <Switch name="nbf" label="Not valid before now (nbf)" />
          <Switch name="jti" label="Unique identifier (jti)" help="A random UUID." defaultChecked />
        </Card>

        <Card title="OpenID Connect">
          <div className="cl-row">
            <Field label="Authorized party (azp)" optional>
              <input className="cl-input" name="azp" spellCheck={false} />
            </Field>
            <Field label="Scope" optional>
              <input className="cl-input" name="scope" placeholder="openid profile email" spellCheck={false} />
            </Field>
            <Field label="Nonce" optional>
              <input className="cl-input" name="nonce" spellCheck={false} />
            </Field>
            <Field label="Authentication context (acr)" optional>
              <input className="cl-input" name="acr" spellCheck={false} />
            </Field>
            <Field label="Authentication methods (amr)" optional help="RFC 8176 values, separated by spaces or commas.">
              <input className="cl-input" name="amr" placeholder="pwd, otp" spellCheck={false} />
            </Field>
            <Field label="Name" optional>
              <input className="cl-input" name="name" />
            </Field>
            <Field label="Email" optional>
              <input className="cl-input" name="email" type="email" spellCheck={false} />
            </Field>
          </div>
          <Switch name="email_verified" label="Email verified (email_verified)" />
          <Switch name="auth_time" label="Signed in now (auth_time)" />
        </Card>

        <Card
          title="More claims"
          footer={
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? "Building…" : "Build token"}
            </Button>
          }
        >
          <Field
            label="Claims as JSON"
            optional
            help="A JSON object, added last: a claim named here replaces the one above."
            error={errors.extra}
          >
            <textarea
              className="cl-textarea"
              name="extra"
              rows={3}
              placeholder='{"roles": ["admin"], "tenant": "acme"}'
              spellCheck={false}
            />
          </Field>
          {failed ? (
            <p role="alert" className="cl-field-error">
              This browser could not sign the token.
            </p>
          ) : null}
        </Card>
      </fieldset>
    </form>
  );
}
