"use server";

import type { Route } from "next";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { parseMetadata } from "@/core/claims/claims";
import { isManagementError, ManagementError } from "@/core/management/errors";
import { type ActionState, parse, perform } from "@/server/actions";
import { readLook } from "@/server/look";

/** What a person or a link types, unique in the tenant (the contract's `OrganizationName`). */
const nameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Give it a name.")
  .max(50, "At most 50 characters.")
  .regex(/^[a-z0-9][a-z0-9_-]*$/, "Only a to z, 0 to 9, hyphens and underscores, starting with a letter or a digit.");
/** What pages show, on one line; empty on creation, Clavia takes the name. */
const displayNameSchema = z
  .string()
  .trim()
  .max(255, "At most 255 characters.")
  .refine((name) => !/\p{Cc}/u.test(name), "One line, without control characters.");

const createSchema = z.object({ name: nameSchema, display_name: displayNameSchema });

/** Create an organization, with nobody in it yet: its page is where members are added, so the dialog goes there. */
export async function createOrganization(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(createSchema, { name: form.get("name") ?? "", display_name: form.get("display_name") ?? "" });
  if (!parsed.ok) {
    return parsed.state;
  }
  const { name, display_name } = parsed.data;
  let created: string | undefined;
  const state = await perform(async ({ api }) => {
    const organization = await nameTaken(
      api.organizations.create({ name, ...(display_name === "" ? {} : { display_name }) }),
      name,
    );
    created = organization.id;

    return `${organization.display_name} created.`;
  });
  if (created !== undefined) {
    redirect(`/organizations/${created}` as Route);
  }

  return state;
}

/** Clavia's `409` on a name: the tenant has an organization of that name. Said at the field, with what to do. */
async function nameTaken<T>(request: Promise<T>, name: string): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (isManagementError(error, "conflict")) {
      const detail = `Another organization is named “${name}”. Choose another.`;
      throw new ManagementError("conflict", detail, [{ pointer: "/name", parameter: null, detail }], null, null, {
        cause: error,
      });
    }
    throw error;
  }
}

const updateSchema = z.object({
  name: nameSchema,
  display_name: displayNameSchema.refine((name) => name !== "", "Give it a display name."),
});

/** Its name and display name. Changing the name changes what a request names it by; its id never changes. */
export async function updateOrganization(organizationId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(updateSchema, { name: form.get("name") ?? "", display_name: form.get("display_name") ?? "" });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    const organization = await nameTaken(api.organizations.update(organizationId, parsed.data), parsed.data.name);
    refresh();

    return `${organization.display_name} saved.`;
  });
}

const metadataSchema = z.object({
  metadata: z
    .string()
    .max(64 * 1024, "That is far over the 16 KiB Clavia keeps.")
    .refine((text) => parseMetadata(text) !== null, 'Enter a JSON object, such as {"plan": "enterprise"}.')
    .transform((text) => parseMetadata(text) ?? {}),
});

/** Replace its metadata whole: a key is removed by leaving it out. */
export async function updateOrganizationMetadata(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = parse(metadataSchema, { metadata: form.get("metadata") ?? "" });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.organizations.update(organizationId, { metadata: parsed.data.metadata });
    refresh();

    return "Metadata saved.";
  });
}

/** Delete it and every membership of it; its people stay, as accounts of the tenant. */
export async function deleteOrganization(organizationId: string): Promise<ActionState> {
  const state = await perform(async ({ api }) => {
    await api.organizations.delete(organizationId);

    return "Organization deleted.";
  });
  if (state.status === "success") {
    redirect("/organizations");
  }

  return state;
}

const userIds = z.array(z.string().min(1).max(64)).min(1).max(100);

/** Make several people members at once; one already a member stays one. */
export async function addMembers(organizationId: string, ids: string[]): Promise<ActionState> {
  const parsed = parse(userIds, ids);
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.organizations.addMembers(organizationId, parsed.data);
    refresh();

    return parsed.data.length === 1 ? "Member added." : `${parsed.data.length} members added.`;
  });
}

/** They leave it, and the roles given them within it go too. */
export async function removeMember(organizationId: string, userId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.organizations.removeMember(organizationId, userId);
    refresh();

    return "Member removed.";
  });
}

/**
 * Make the member's roles within the organization exactly these. Clavia gives and takes them one change at a time
 * (`POST` the roles to give, `DELETE` each one to take), so the difference with what they hold now is sent: the roles
 * to give in one call, then each one to take.
 */
export async function replaceMemberRoles(
  organizationId: string,
  userId: string,
  roleIds: string[],
): Promise<ActionState> {
  const parsed = parse(z.array(z.string().min(1).max(64)).max(100), roleIds);
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    const held = new Set((await api.organizations.memberRoles(organizationId, userId)).map((role) => role.id));
    const wanted = new Set(parsed.data);
    const toGive = [...wanted].filter((id) => !held.has(id));
    const toTake = [...held].filter((id) => !wanted.has(id));
    if (toGive.length > 0) {
      await api.organizations.giveRoles(organizationId, userId, toGive);
    }
    for (const roleId of toTake) {
      await api.organizations.takeRole(organizationId, userId, roleId);
    }
    refresh();

    return toGive.length + toTake.length === 0 ? "Nothing to change." : "Roles saved.";
  });
}

/**
 * An organization's look, saved with one button: its colour and backgrounds that changed, each cleared when emptied
 * (the tenant's then shows), and the logo when one was chosen. Its name is its display name, never part of it.
 */
export async function saveOrganizationLook(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const read = await readLook(form, { named: false });
  if (!read.ok) {
    return read.state;
  }
  const { update, changed, logo } = read.look;

  return perform(async ({ api }) => {
    if (changed) {
      await api.branding.updateOrganization(organizationId, {
        ...(update.accent_color !== undefined ? { accent_color: update.accent_color } : {}),
        ...(update.page_background !== undefined ? { page_background: update.page_background } : {}),
      });
    }
    if (logo !== null) {
      await api.branding.setOrganizationLogo(organizationId, logo);
    }
    refresh();

    return logo !== null && !changed ? "Logo saved." : "Look saved.";
  });
}

/** Its pages show the tenant's logo again. */
export async function removeOrganizationLogo(organizationId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.branding.removeOrganizationLogo(organizationId);
    refresh();

    return "Its pages show the tenant's logo again.";
  });
}
