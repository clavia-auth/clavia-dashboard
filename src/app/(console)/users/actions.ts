"use server";

import type { Route } from "next";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { parseMetadata } from "@/core/claims/claims";
import { isManagementError, ManagementError, type ManagementErrorKind } from "@/core/management/errors";
import { passwordProblem, invitationNotSent } from "@/core/users";
import { type ActionState, parse, perform } from "@/server/actions";

/**
 * What an operator can do to an account. Every action re-reads the operator and goes
 * through the Management API, which checks their scope again; the page only decided what
 * to offer.
 */

const optional = z
  .string()
  .trim()
  .max(255)
  .transform((value) => (value === "" ? null : value));

/** Clavia's limits on a password (`passwordProblem`), for creating a user and for setting one. */
const password = z.string().superRefine((value, context) => {
  const problem = passwordProblem(value);
  if (problem !== null) context.addIssue({ code: "custom", message: problem });
});

const newAccount = {
  email: z.email("Enter an email address.").trim().max(254),
  name: optional,
  connection: z.string().trim().min(1).max(64).optional(),
  email_verified: z.boolean(),
};

/** A new account is invited to choose its password, or given one now: never both, never neither. */
const createSchema = z.discriminatedUnion("password_choice", [
  z.object({ ...newAccount, password_choice: z.literal("invite") }),
  z.object({ ...newAccount, password_choice: z.literal("set"), password }),
]);

/**
 * What creating a user tells its dialog: the action's usual outcome, or `uninvited` when the account was made but
 * its invitation was not sent, so the dialog says the account exists and leads to it.
 */
export type CreateUserState =
  ActionState | Readonly<{ status: "uninvited"; userId: string; message: string; at: number }>;

/**
 * Create an account in a pool, then, for an invitation, mail it the link to choose its password
 * (`POST /api/v1/users/{id}/password-reset`, which needs `create:user_tickets`, checked before anything is made).
 * Once both are done, the operator lands on the account. The two calls are not one transaction: when the mail is
 * refused after the account was made, the account is kept and the dialog says so.
 */
export async function createUser(_: CreateUserState, form: FormData): Promise<CreateUserState> {
  const parsed = parse(createSchema, {
    email: form.get("email"),
    name: form.get("name") ?? "",
    connection: form.get("connection") || undefined,
    email_verified: form.get("email_verified") === "on",
    password_choice: form.get("password_choice"),
    password: form.get("password") ?? undefined,
  });
  if (!parsed.ok) {
    return parsed.state;
  }
  const { name, password_choice: choice, ...account } = parsed.data;
  let created: string | undefined;
  let notSent: ManagementErrorKind | undefined;
  const state = await perform(async ({ api, operator }) => {
    if (choice === "invite" && !operator.can("create:user_tickets")) {
      throw new ManagementError(
        "forbidden",
        "Sending an invitation needs create:user_tickets.",
        [],
        "create:user_tickets",
      );
    }
    created = (await api.users.create({ ...account, is_active: true, ...(name === null ? {} : { name }) })).id;
    if (choice === "invite") {
      try {
        await api.users.sendPasswordLink(created);
      } catch (error) {
        // The account exists whatever the mail did: say so rather than let a refusal read as "nothing was done".
        if (!isManagementError(error)) throw error;
        notSent = error.kind;
      }
    }

    return `Created ${account.email}.`;
  });
  if (created !== undefined && notSent !== undefined) {
    refresh();

    return { status: "uninvited", userId: created, message: invitationNotSent(notSent), at: Date.now() };
  }
  if (created !== undefined) {
    redirect(`/users/${created}` as Route);
  }

  return state;
}

const profileSchema = z.object({
  email: z.email("Enter an email address.").trim().max(254),
  email_verified: z.boolean(),
  name: optional,
  given_name: optional,
  family_name: optional,
  nickname: optional,
  picture: optional.pipe(z.url("Enter a URL.").nullable()),
  locale: optional,
});

export async function updateProfile(userId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(profileSchema, {
    email: form.get("email"),
    email_verified: form.get("email_verified") === "on",
    name: form.get("name") ?? "",
    given_name: form.get("given_name") ?? "",
    family_name: form.get("family_name") ?? "",
    nickname: form.get("nickname") ?? "",
    picture: form.get("picture") ?? "",
    locale: form.get("locale") ?? "",
  });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.users.update(userId, parsed.data);
    refresh();

    return "Profile saved.";
  });
}

const metadataSchema = z.object({
  app_metadata: z
    .string()
    .max(64 * 1024, "That is far over the 16 KiB Clavia keeps.")
    .refine((text) => parseMetadata(text) !== null, 'Enter a JSON object, such as {"plan": "enterprise"}.')
    .transform((text) => parseMetadata(text) ?? {}),
});

/** Replace the account's application metadata whole: a key is removed by leaving it out. */
export async function updateAppMetadata(userId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(metadataSchema, { app_metadata: form.get("app_metadata") ?? "" });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.users.update(userId, { app_metadata: parsed.data.app_metadata });
    refresh();

    return "Application metadata saved.";
  });
}

const passwordSchema = z.object({
  password,
});

export async function setPassword(userId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(passwordSchema, { password: form.get("password") });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.users.update(userId, { password: parsed.data.password });
    refresh();

    return "Password set.";
  });
}

export async function setActive(userId: string, active: boolean): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.users.update(userId, { is_active: active });
    refresh();

    return active ? "Account reactivated." : "Account deactivated; its sessions were ended.";
  });
}

export async function resetMfa(userId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.users.resetMfa(userId);
    refresh();

    return "Two-factor authentication turned off. They can set it up again.";
  });
}

/** Mail the user the link to choose a password: an invitation for an account without one, a reset for one with. */
export async function sendPasswordLink(userId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    try {
      const { kind } = await api.users.sendPasswordLink(userId);
      refresh();

      return kind === "invitation"
        ? "Invitation sent. The link works once and expires."
        : "Password reset link sent. The link works once and expires.";
    } catch (error) {
      if (isManagementError(error, "service_unavailable")) {
        throw new ManagementError("service_unavailable", "No mail can be sent from this deployment. Nothing was done.");
      }
      throw error;
    }
  });
}

export async function deleteUser(userId: string): Promise<ActionState> {
  const state = await perform(async ({ api }) => {
    await api.users.delete(userId);

    return "User deleted.";
  });
  if (state.status === "success") {
    redirect("/users");
  }

  return state;
}

export async function replaceRoles(userId: string, roleIds: string[]): Promise<ActionState> {
  const parsed = parse(z.array(z.string().min(1).max(64)).max(100), roleIds);
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.users.replaceRoles(userId, parsed.data);
    refresh();

    return "Roles saved.";
  });
}

export async function endSession(userId: string, sid: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.users.endSession(userId, sid);
    refresh();

    return "Session ended.";
  });
}

export async function endAllSessions(userId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.users.endSessions(userId);
    refresh();

    return "Every session ended.";
  });
}

export async function withdrawConsent(userId: string, clientId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.users.withdrawConsent(userId, clientId);
    refresh();

    return "Consent withdrawn. The application will ask again.";
  });
}

export async function removePasskey(userId: string, passkeyId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.users.removePasskey(userId, passkeyId);
    refresh();

    return "Passkey removed. They can add it again from a device they have.";
  });
}

export async function unlinkIdentity(userId: string, connection: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.users.unlinkIdentity(userId, connection);
    refresh();

    return "Identity unlinked.";
  });
}
