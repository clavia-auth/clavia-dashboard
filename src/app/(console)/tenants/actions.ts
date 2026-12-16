"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { isManagementError, ManagementError } from "@/core/management/errors";
import type { TenantInvitation } from "@/core/management/schemas";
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
