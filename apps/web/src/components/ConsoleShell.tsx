import type { ReactNode } from "react";
import {
  ConsoleMenu,
  ConsoleMenuCount,
  ConsoleTabs,
} from "#src/components/console/ConsoleMenu.tsx";
import { ConsoleScope } from "#src/components/console/ConsoleScope.tsx";
import { UNKNOWN_ACCOUNT, accountOf, onConsole } from "#src/lib/account.ts";
import { webConfig } from "#src/lib/config.ts";
import type { ConsolePage } from "#src/lib/console-page.ts";
import { FailedPage } from "#src/ui/FailedPage.tsx";
import { PageTabsScope } from "#src/ui/PageState.tsx";
import { AppShell } from "#src/ui/Shell.tsx";

/**
 * The frame of the console pages: a night top bar with "Console" beside the logo at every width, so it is never
 * mistaken for an organizer's dashboard (CP20), the console's menu, and the tabs of a page that has sisters. It sits
 * in a layout, so it stays while the pages beside it change.
 */
export function ConsoleShell({
  page,
  children,
}: Readonly<{ page: ConsolePage; children: ReactNode }>) {
  const { language } = page;
  if (page.kind === "unavailable") {
    return (
      <AppShell language={language} account={UNKNOWN_ACCOUNT} area="console">
        <FailedPage language={language} />
      </AppShell>
    );
  }
  return (
    <ConsoleScope>
      <AppShell
        language={language}
        account={onConsole(accountOf(page.me), webConfig())}
        area="console"
        nav={<ConsoleMenu language={language} />}
        find
        menuCount={<ConsoleMenuCount language={language} />}
      >
        <PageTabsScope tabs={<ConsoleTabs language={language} />}>{children}</PageTabsScope>
      </AppShell>
    </ConsoleScope>
  );
}
