"use server";

import type { Route } from "next";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { DOMAIN_NAME, MAX_CUSTOM_DOMAINS } from "@/core/custom-domains";
import { isManagementError, ManagementError } from "@/core/management/errors";
import { type ActionState, parse, perform } from "@/server/actions";

const addSchema = z.object({
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter the domain's host name.")
    .max(253, "At most 253 characters.")
    .refine((name) => !name.endsWith("."), "Leave out the trailing dot.")
    .refine((name) => !/^[a-z][a-z0-9+.-]*:\/\//.test(name), "Enter the host name alone, without https://.")
    .refine((name) => DOMAIN_NAME.test(name), "A host name of two labels or more, such as login.acme.example."),
});

/**
 * Add a custom domain: Clavia keeps it pending, serving nothing, and names the records to publish, which the domain's
 * page shows; so the dialog goes there.
 */
export async function addCustomDomain(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(addSchema, { domain: form.get("domain") ?? "" });
  if (!parsed.ok) {
    return parsed.state;
  }
  let added: string | undefined;
  const state = await perform(async ({ api }) => {
    const domain = await refusedToAdd(api.customDomains.create({ domain: parsed.data.domain }));
    added = domain.id;

    return `${domain.domain} added.`;
  });
  if (added !== undefined) {
    redirect(`/custom-domains/${added}` as Route);
  }

  return state;
}

/**
 * Clavia's `409` on adding one has four reasons, which its detail names without repeating the domain: custom domains
 * off on the server, this tenant's already, another tenant's, or twenty already. The last is said with what to do.
 */
async function refusedToAdd<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (isManagementError(error, "conflict") && /at most/i.test(error.message)) {
      throw new ManagementError(
        "conflict",
        `A tenant has ${MAX_CUSTOM_DOMAINS} custom domains at most. Delete one it no longer uses, then add this one.`,
        [],
        null,
        null,
        { cause: error },
      );
    }
    throw error;
  }
}

/**
 * Ask Clavia to look for the domain's `TXT` record now. Found, the domain is verified and serves; not found, Clavia
 * answers `409` and nothing changes, which is said in the operator's words: DNS takes a while.
 */
export async function verifyCustomDomain(customDomainId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    const domain = await notFoundYet(api.customDomains.verify(customDomainId));
    refresh();

    return `${domain.domain} is verified: it serves the tenant.`;
  });
}

async function notFoundYet<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (isManagementError(error, "conflict") && /TXT record/.test(error.message)) {
      throw new ManagementError(
        "conflict",
        "The TXT record was not found. Check its name and value; a record just published can take a while to be seen.",
        [],
        null,
        null,
        { cause: error },
      );
    }
    throw error;
  }
}

/** Delete the domain: it stops serving at once. */
export async function deleteCustomDomain(customDomainId: string): Promise<ActionState> {
  const state = await perform(async ({ api }) => {
    await api.customDomains.delete(customDomainId);

    return "Custom domain deleted.";
  });
  if (state.status === "success") {
    redirect("/custom-domains");
  }

  return state;
}
