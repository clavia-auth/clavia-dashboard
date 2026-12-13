import "@/components/shell/shell.css";

import { ConsoleNav } from "@/components/shell/console-nav";
import { visibleSections } from "@/components/shell/navigation";
import { TopBar } from "@/components/shell/top-bar";
import { attentionOf } from "@/server/attention";
import { config } from "@/server/config";
import { signedIn } from "@/server/operator";

/**
 * The console: every page an operator works in, behind sign-in. The navigation lists only the sections the
 * operator's token can read; the top bar says which deployment this is and how long the session has left.
 */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { operator, api, signedInAt } = await signedIn();
  const settings = config();

  return (
    <div className="cl-console">
      <a href="#content" className="cl-skip">
        Skip to the page
      </a>
      <ConsoleNav
        sections={visibleSections((scope) => operator.can(scope))}
        attention={attentionOf(operator, api)}
        issuer={settings.issuer.host}
        operator={{
          name: operator.displayName,
          email: operator.identity.email,
          initials: operator.initials,
          picture: operator.identity.picture,
        }}
      />
      <div className="cl-console-main">
        <TopBar
          environment={settings.environment}
          host={settings.issuer.host}
          deadline={signedInAt > 0 ? signedInAt + settings.sessionLifetime * 1000 : null}
          idleMinutes={Math.round(settings.sessionIdleTimeout / 60)}
        />
        <main id="content" tabIndex={-1} className="flex flex-1 flex-col gap-6 p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
