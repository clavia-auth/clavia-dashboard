"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { isManagementError, ManagementError } from "@/core/management/errors";
import type { KeyReferences, TenantInvitation, TenantKeysUpdate } from "@/core/management/schemas";
import { KEY_REFERENCE, keyKind, referenceList, USAGE_LABELS } from "@/core/tenant-keys";
import { tenantAccess } from "@/core/tenants";
import { type ActionState, parse, perform } from "@/server/actions";

/**
 * A new tenant's bootstrap client, handed to the dialog once: Clavia keeps only its secret's hash and never shows it
 * again. With it the tenant's own token endpoint gives a token for the tenant's own Management API.
 */
export type CreatedTenantSecret = Readonly<{
  tenantId: string;
  name: string;
  issuer: string;
  clientId: string;
  secret: string;
  tokenEndpoint: string;
  audience: string;
  administrator: string | null;
  invitation: TenantInvitation;
}>;

export type CreateTenantState = ActionState & { readonly created?: CreatedTenantSecret };

/** A DNS label, as Clavia takes it; a reserved one (`auth`, `management`…) is Clavia's to refuse, at `/slug`. */
const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "At least 3 characters.")
  .max(40, "At most 40 characters.")
  .regex(/^[a-z0-9-]+$/, "Only a to z, 0 to 9 and hyphens.")
  .refine((slug) => !slug.startsWith("-") && !slug.endsWith("-"), "It cannot start or end with a hyphen.")
  .refine((slug) => slug.slice(2, 4) !== "--", "Two hyphens cannot be its third and fourth characters.");
const nameSchema = z
  .string()
  .trim()
  .min(1, "Give it a name.")
  .max(100, "At most 100 characters.")
  // One line of printable characters, as Clavia takes it.
  .refine((name) => !/\p{Cc}/u.test(name), "One line, without control characters.");

const createSchema = z.object({
  slug: slugSchema,
  name: nameSchema,
  administrator: z.union([z.literal(""), z.email("Enter an email address.").trim().max(320)]),
});

/**
 * Create a tenant. Clavia makes everything it needs in one go, its bootstrap client too, whose secret is in this answer
 * alone; with an administrator's address, it also mails them an invitation, whose outcome the dialog says.
 */
export async function createTenant(_: CreateTenantState, form: FormData): Promise<CreateTenantState> {
  const parsed = parse(createSchema, {
    slug: form.get("slug") ?? "",
    name: form.get("name") ?? "",
    administrator: String(form.get("administrator") ?? "").trim(),
  });
  if (!parsed.ok) {
    return parsed.state;
  }
  const { slug, name, administrator } = parsed.data;
  let created: CreatedTenantSecret | undefined;
  const state = await perform(async ({ api }) => {
    const tenant = await slugTaken(
      api.tenants.create({ slug, name, ...(administrator === "" ? {} : { administrator: { email: administrator } }) }),
      slug,
    );
    const access = tenantAccess(tenant);
    created = {
      tenantId: tenant.id,
      name: tenant.name,
      issuer: tenant.issuer,
      clientId: tenant.bootstrap_client.client_id,
      secret: tenant.bootstrap_client.client_secret,
      tokenEndpoint: access.tokenEndpoint,
      audience: access.audience,
      administrator: administrator === "" ? null : administrator,
      invitation: tenant.invitation,
    };
    refresh();

    return `${tenant.name} created.`;
  });

  return { ...state, ...(created !== undefined ? { created } : {}) };
}

/** Clavia's `409` on creating one: the slug is another tenant's. Said at the field, in words that say what to do. */
async function slugTaken<T>(request: Promise<T>, slug: string): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (isManagementError(error, "conflict")) {
      const detail = `Another tenant has the slug “${slug}”. Choose another.`;
      throw new ManagementError("conflict", detail, [{ pointer: "/slug", parameter: null, detail }], null, null, {
        cause: error,
      });
    }
    throw error;
  }
}

const renameSchema = z.object({ name: nameSchema });

/** Rename a tenant: the operators' word for it. Its slug, in its issuer and hosts, never changes. */
export async function renameTenant(tenantId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(renameSchema, { name: form.get("name") ?? "" });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    const tenant = await api.tenants.update(tenantId, parsed.data);
    refresh();

    return `Renamed ${tenant.name}.`;
  });
}

/** Delete a tenant and everything of it. Clavia refuses the system tenant (`409`), which the page never offers. */
export async function deleteTenant(tenantId: string): Promise<ActionState> {
  const state = await perform(async ({ api }) => {
    await api.tenants.delete(tenantId);

    return "Tenant deleted.";
  });
  if (state.status === "success") {
    redirect("/tenants");
  }

  return state;
}

const referenceMessage = "What the provider calls one key version: up to 512 visible characters, no space.";
const activeReference = (label: string) =>
  z.string().trim().min(1, `${label}: name the active key.`).regex(KEY_REFERENCE, referenceMessage);
const nextReference = z.union([z.literal(""), z.string().trim().regex(KEY_REFERENCE, referenceMessage)]);
const retiredReferences = z
  .string()
  .transform(referenceList)
  .pipe(z.array(z.string().regex(KEY_REFERENCE, referenceMessage)).max(10, "Ten retired keys at most."));

/**
 * Name a tenant's keys of one kind at the instance's provider: a usage, or the SAML pair, both at once. Each field is
 * `{usage}/active`, `{usage}/next`, `{usage}/retired`, as Clavia points its refusals (`/signing/active`), so a reference
 * the provider refuses is said at its field. Moving a kind there for the first time cannot be undone: `moving` says the
 * page asked, and the form must carry the acknowledgement.
 */
export async function setTenantKeys(
  tenantId: string,
  kind: string,
  moving: boolean,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const description = keyKind(kind);
  if (description === undefined) {
    return { status: "error", message: "No such kind of key.", fields: {}, at: Date.now() };
  }
  const shape: Record<string, z.ZodType> = {};
  const values: Record<string, unknown> = {};
  for (const usage of description.usages) {
    shape[`${usage}/active`] = activeReference(USAGE_LABELS[usage]);
    shape[`${usage}/next`] = nextReference;
    shape[`${usage}/retired`] = retiredReferences;
    for (const part of ["active", "next", "retired"]) values[`${usage}/${part}`] = form.get(`${usage}/${part}`) ?? "";
  }
  if (moving) {
    shape.acknowledged = z.literal("on", { error: "Confirm that there is no way back." });
    values.acknowledged = form.get("acknowledged") ?? "";
  }
  const parsed = parse(z.object(shape), values);
  if (!parsed.ok) {
    return parsed.state;
  }
  const data = parsed.data as Record<string, unknown>;
  const update: TenantKeysUpdate = {};
  for (const usage of description.usages) {
    const next = data[`${usage}/next`] as string;
    update[usage] = {
      active: data[`${usage}/active`] as string,
      next: next === "" ? null : next,
      retired: data[`${usage}/retired`] as KeyReferences["retired"],
    };
  }

  return perform(async ({ api }) => {
    await api.tenants.setKeys(tenantId, update);
    refresh();

    return moving ? `${description.label} are now kept at the provider.` : `${description.label} saved.`;
  });
}
