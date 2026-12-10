import {
  AppWindowIcon,
  BoxesIcon,
  BracesIcon,
  FingerprintPatternIcon,
  GlobeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  type LucideProps,
  PlugIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
  TicketIcon,
  UsersIcon,
  WebhookIcon,
} from "lucide-react";

import type { Section } from "./navigation";

const ICONS = {
  overview: LayoutDashboardIcon,
  users: UsersIcon,
  applications: AppWindowIcon,
  apis: BoxesIcon,
  roles: ShieldCheckIcon,
  connections: PlugIcon,
  keys: KeyRoundIcon,
  tokens: TicketIcon,
  audit: ScrollTextIcon,
  webhooks: WebhookIcon,
  endpoints: GlobeIcon,
  session: FingerprintPatternIcon,
  jwt: BracesIcon,
} as const;

export function SectionIcon({ icon, ...props }: { icon: Section["icon"] } & LucideProps) {
  const Icon = ICONS[icon];

  return <Icon aria-hidden {...props} />;
}
