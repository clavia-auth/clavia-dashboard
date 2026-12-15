"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { ALL_EVENTS, SUBSCRIBABLE } from "@/components/webhooks/events";
import { isManagementError, ManagementError } from "@/core/management/errors";
import { MAX_WEBHOOKS, webhookName } from "@/core/webhooks";
import { type ActionState, parse, perform } from "@/server/actions";

/** A webhook's secret, handed to the dialog once: Clavia keeps it sealed and never shows it again. */
export type IssuedSecret = Readonly<{ webhookId: string; name: string; url: string; secret: string }>;

export type SecretState = ActionState & { readonly issued?: IssuedSecret };

const urlSchema = z
  .string()
  .trim()
  .min(9, "An https address, such as https://example.com/hooks.")
  .max(2048, "At most 2048 characters.")
  .refine((value) => value.startsWith("https://"), "It must start with https://.");
const descriptionSchema = z.string().trim().max(120, "At most 120 characters.");
const eventsSchema = z
  .array(z.string())
  .min(1, "Pick at least one event, or choose every event.")
  .refine((events) => events.every((event) => event === ALL_EVENTS || (SUBSCRIBABLE as string[]).includes(event)), {
    message: "Pick events from the list.",
  });

/** What the picker posted: every event, or the types ticked. */
function eventsOf(form: FormData): string[] {
  return form.get("all_events") === "on" ? [ALL_EVENTS] : form.getAll("events").map(String);
}

/** Clavia's `409`, in words that say what to do: its own detail names no webhook and no limit. */
async function explainingConflict<T>(request: Promise<T>, message: string): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (isManagementError(error, "conflict")) {
      throw new ManagementError("conflict", message, error.fields, null, null, { cause: error });
    }
    throw error;
  }
}

const createSchema = z.object({ url: urlSchema, description: descriptionSchema, events: eventsSchema });

/** Add a webhook. Clavia generates its secret and hands it out this once; a twenty-first webhook is refused. */
export async function createWebhook(_: SecretState, form: FormData): Promise<SecretState> {
  const parsed = parse(createSchema, {
    url: form.get("url"),
    description: form.get("description") ?? "",
    events: eventsOf(form),
  });
  if (!parsed.ok) {
    return parsed.state;
  }
  let issued: IssuedSecret | undefined;
  const state = await perform(async ({ api }) => {
    const created = await explainingConflict(
      api.webhooks.create(parsed.data),
      `Clavia keeps ${MAX_WEBHOOKS} webhooks at most. Delete one you no longer use, then add this one.`,
    );
    issued = { webhookId: created.id, name: webhookName(created), url: created.url, secret: created.secret };
    refresh();

    return `${webhookName(created)} added.`;
  });

  return { ...state, ...(issued !== undefined ? { issued } : {}) };
}

const updateSchema = z.object({
  description: descriptionSchema,
  url: urlSchema.optional(),
  events: eventsSchema.optional(),
});

/**
 * Save a webhook's settings. Where it points and what it hears are sent only when the operator may change them
 * (`retarget`: Clavia also asks for `read:audit_events`, since streaming the log is reading it), so a disabled field is
 * never read as empty.
 */
export async function updateWebhook(
  webhookId: string,
  retarget: boolean,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = parse(updateSchema, {
    description: form.get("description") ?? "",
    url: retarget ? form.get("url") : undefined,
    events: retarget ? eventsOf(form) : undefined,
  });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.webhooks.update(webhookId, parsed.data);
    refresh();

    return "Webhook saved.";
  });
}

/**
 * Switch a webhook on or off. Off, its pending deliveries are abandoned and nothing is sent until it is on again; either
 * way Clavia starts its five days of failures over.
 */
export async function setWebhookEnabled(webhookId: string, enabled: boolean): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.webhooks.update(webhookId, { is_enabled: enabled });
    refresh();

    return enabled ? "Webhook switched on." : "Webhook switched off. Nothing is sent to it.";
  });
}

/** A new signing secret, shown once; the previous one signs beside it for 24 hours. */
export async function rotateWebhookSecret(webhookId: string): Promise<SecretState> {
  let issued: IssuedSecret | undefined;
  const state = await perform(async ({ api }) => {
    const rotated = await api.webhooks.rotateSecret(webhookId);
    issued = { webhookId: rotated.id, name: webhookName(rotated), url: rotated.url, secret: rotated.secret };
    refresh();

    return "Secret rotated. The previous one signs beside it for 24 hours.";
  });

  return { ...state, ...(issued !== undefined ? { issued } : {}) };
}

/** Send `webhook.tested` to this webhook alone. Clavia refuses it (`409`) for a webhook switched off. */
export async function testWebhook(webhookId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await explainingConflict(
      api.webhooks.test(webhookId),
      "This webhook is switched off. Switch it on, then send a test event.",
    );
    refresh();

    return "Test event queued. It is sent within the minute: see the deliveries.";
  });
}

export async function deleteWebhook(webhookId: string): Promise<ActionState> {
  const state = await perform(async ({ api }) => {
    await api.webhooks.delete(webhookId);

    return "Webhook deleted.";
  });
  if (state.status === "success") {
    redirect("/webhooks");
  }

  return state;
}
