import { DesignPage } from "#src/components/design/DesignPage.tsx";
import { LayoutFixed } from "#src/components/design/FixedPanels.tsx";
import { LayoutMenu, LayoutPanel } from "#src/components/design/LayoutPanel.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string }> }>;

/** What stands where in the app: Home, the bar and the event's page of facts, with the organizer's own cards (FR-1749). */
export default async function LayoutPage({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <DesignPage tab="layout" menu={<LayoutMenu />} fixed={<LayoutFixed />}>
      <LayoutPanel />
    </DesignPage>
  ) : null;
}
