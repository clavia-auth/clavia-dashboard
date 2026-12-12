/**
 * A signing key's certificate as a relying party is given it. The Management API hands it out as DER in
 * standard base64, the JWKS's `x5c` form; people paste and download it as PEM (RFC 7468 §5).
 */

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * The `BEGIN CERTIFICATE` PEM of a certificate given as DER in base64, wrapped at 64 columns as RFC 7468
 * §2 asks, ending with a newline.
 *
 * @throws RangeError when `der` is not standard base64.
 */
export function certificatePem(der: string): string {
  if (!BASE64.test(der) || der.length % 4 !== 0) {
    throw new RangeError("A certificate here is DER in standard base64.");
  }
  const lines = der.match(/.{1,64}/g) ?? [];

  return `-----BEGIN CERTIFICATE-----\n${lines.join("\n")}\n-----END CERTIFICATE-----\n`;
}

/** The file a key's certificate downloads as: its `kid` (base64url, safe in a file name), then `.pem`. */
export function certificateFileName(kid: string): string {
  return `${kid.replace(/[^A-Za-z0-9_-]/g, "_")}.pem`;
}
