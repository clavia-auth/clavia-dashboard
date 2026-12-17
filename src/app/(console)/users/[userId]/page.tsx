import { Suspense } from "react";

import { RelativeTime } from "@/components/app/relative-time";
import { isManagementError } from "@/core/management/errors";
import { takesPassword } from "@/core/users";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { MetadataForm } from "../../metadata-form";
import { updateAppMetadata } from "../actions";
import { accountConnection, userById } from "./data";
import { PasswordCard } from "./password-card";
import { ProfileForm } from "./profile-form";
import { SignInCard } from "./sign-in-card";
import { lastSignIn } from "./words";

type Props = { params: Promise<{ userId: string }> };

export default async function UserProfilePage({ params }: Props) {
  const { operator } = await signedIn();
  const { userId } = await params;
  const user = await userById(userId);
  const connection = await accountConnection(user.connection);
  const password = takesPassword(user.connection, connection?.strategy ?? null);
  const editable = operator.can("update:users");
  // Writing it is granting access, so it takes its own scope beside update:users.
  const missing = !operator.can("update:users")
    ? "update:users"
    : !operator.can("update:users_app_metadata")
      ? "update:users_app_metadata"
      : null;

  // As designed: the profile on the left, the password above the metadata on the right; one column on a phone. Only an
  // account in a pool has a password that counts: one in another connection (social, enterprise, the `email` one)
  // signs in through it, so it has no Password card, neither its link nor a password to set, but a Sign-in card that
  // says how it gets in, with the same last sign-in.
  const last = (
    <Suspense fallback={null}>
      <LastSignIn userId={user.id} />
    </Suspense>
  );
  return (
    <div className="cl-columns">
      <ProfileForm user={user} editable={editable} />
      <div className="cl-stack">
        {password ? (
          <PasswordCard
            user={user}
            canSetPassword={editable}
            canSendLink={operator.can("create:user_tickets")}
            lastSignIn={last}
          />
        ) : (
          <SignInCard user={user} connection={connection} lastSignIn={last} />
        )}
        <MetadataForm
          field="app_metadata"
          metadata={user.app_metadata}
          title="Application metadata"
          description="Facts only operators write, such as a tenant or a plan. Claim mappings copy them into tokens, so keep nothing secret here. Saving replaces the whole set."
          action={updateAppMetadata.bind(null, user.id)}
          version={JSON.stringify(user.app_metadata)}
          editable={missing === null}
          missing={missing}
        />
      </div>
    </div>
  );
}

/**
 * The Password card's Last sign-in, from the person's open sessions (the Sessions tab's read), streamed so it never
 * holds the page. With no session open, or when the read fails, the card leaves the fact out rather than guess.
 */
async function LastSignIn({ userId }: { userId: string }) {
  const { api } = await signedIn();
  let sessions;
  try {
    sessions = await load(api.users.sessions(userId));
  } catch (error) {
    if (!isManagementError(error)) throw error;
    return null;
  }
  const last = lastSignIn(sessions);
  if (last === null) return null;

  return (
    <>
      <dt>Last sign-in</dt>
      <dd>
        <RelativeTime value={last.at} />
        {last.how !== null ? `, ${last.how}` : null}
      </dd>
    </>
  );
}
