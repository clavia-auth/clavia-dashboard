import { permanentRedirect } from "next/navigation";

/** The section's old address: the signing, encryption and SAML keys are the Keys page's tabs now. */
export default function SigningKeysPage() {
  permanentRedirect("/keys");
}
