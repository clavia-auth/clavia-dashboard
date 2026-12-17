import {
  AppWindowIcon,
  BoxesIcon,
  BriefcaseBusinessIcon,
  BracesIcon,
  Building2Icon,
  FingerprintPatternIcon,
  GlobeIcon,
  GlobeLockIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  LogInIcon,
  type LucideProps,
  PaletteIcon,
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
  tenants: Building2Icon,
  domains: GlobeLockIcon,
  branding: PaletteIcon,
  organizations: BriefcaseBusinessIcon,
  endpoints: GlobeIcon,
  session: FingerprintPatternIcon,
  jwt: BracesIcon,
  authorize: LogInIcon,
} as const;

export function SectionIcon({ icon, ...props }: { icon: Section["icon"] } & LucideProps) {
  const Icon = ICONS[icon];

  return <Icon aria-hidden {...props} />;
}
