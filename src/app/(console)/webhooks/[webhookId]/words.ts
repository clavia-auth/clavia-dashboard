import type { ConsequenceDialogContent as DialogContent } from "@/components/app/consequence-action";
import { SECRET_OVERLAP_HOURS, webhookHost } from "@/core/webhooks";

/**
 * What a webhook's confirmations say, apart from React so they are tested on their own. Clavia's rules are its
 * docs/design/webhooks.md: a rotated secret signs beside the new one for a day; a webhook switched off abandons its
 * pending deliveries; a deleted one takes its delivery log with it.
 */
type Subject = Readonly<{ name: string; url: string }>;

/** Rotating the signing secret: nothing stops at once, both secrets sign for 24 hours. */
export function rotateDialog({ name }: Subject): DialogContent {
  return {
    title: `Rotate the signing secret of ${name}?`,
    children: "For when the secret may have leaked. The receiver needs the new one.",
    steps: [
      "A new secret is shown to you once.",
      `For ${SECRET_OVERLAP_HOURS} hours every event is signed with the old and the new secret.`,
      "After that, only the new one signs.",
    ],
    stops: `Nothing at once: for ${SECRET_OVERLAP_HOURS} hours each event is signed with both secrets.`,
    keeps: "Deliveries, the address and the events.",
    confirmLabel: "Rotate the secret",
  };
}

/** Switching off: deliveries stop, pending ones are abandoned; the webhook keeps its secret and settings. */
export function switchOffDialog({ name, url }: Subject): DialogContent {
  return {
    title: `Switch off ${name}?`,
    children: "Nothing more is sent until you switch it on again.",
    stops: `Deliveries to ${webhookHost(url)}. Pending deliveries are abandoned.`,
    keeps: "The webhook, its secret and its settings.",
    confirmLabel: "Switch off",
  };
}

/** Switching on again: contained, and the five days of failures start over. */
export function switchOnDialog({ name, url }: Subject): DialogContent {
  return {
    title: `Switch on ${name}?`,
    children: `Clavia sends the events it subscribes to ${webhookHost(url)} again, from now on: what happened while it was off is not sent. If every delivery then fails for five days, Clavia switches it off again.`,
    confirmLabel: "Switch on",
  };
}

/** Deleting, which cannot be undone: the name typed. */
export function deleteDialog({ name, url }: Subject): DialogContent {
  return {
    title: `Delete ${name}?`,
    children: "Nothing more is sent, and its delivery log goes with it.",
    irreversible: true,
    stops: `Every delivery to ${webhookHost(url)}, and its log.`,
    keeps: "The audit log itself.",
    requirement: "Needs delete:webhooks: you hold it.",
    confirmWord: name,
    confirmLabel: "Delete webhook",
  };
}

/** What a More menu item does: send the test at once, or open one of the confirmations. */
export type WebhookAction = "test" | "rotate" | "switch-on" | "switch-off" | "delete";

export type WebhookMenuEntry = Readonly<{
  label: string;
  action: WebhookAction;
  danger?: boolean;
  disabledReason?: string;
}>;

/**
 * The More menu of a webhook, as far as the operator's scopes go: a test needs `update:webhooks` and
 * `read:audit_events`, and Clavia refuses it (`409`) for a webhook switched off, so the item says why instead; rotating
 * and switching need `update:webhooks`; deleting, `delete:webhooks`. Switching off and deleting come last, below a line.
 */
export function webhookMenu(
  can: Readonly<{ test: boolean; update: boolean; remove: boolean }>,
  enabled: boolean,
): WebhookMenuEntry[] {
  return [
    ...(can.test
      ? [
          {
            label: "Send a test event",
            action: "test" as const,
            ...(enabled ? {} : { disabledReason: "Switched off: switch it on first." }),
          },
        ]
      : []),
    ...(can.update ? [{ label: "Rotate the signing secret…", action: "rotate" as const }] : []),
    ...(can.update && !enabled ? [{ label: "Switch on…", action: "switch-on" as const }] : []),
    ...(can.update && enabled ? [{ label: "Switch off…", action: "switch-off" as const, danger: true }] : []),
    ...(can.remove ? [{ label: "Delete webhook…", action: "delete" as const, danger: true }] : []),
  ];
}
