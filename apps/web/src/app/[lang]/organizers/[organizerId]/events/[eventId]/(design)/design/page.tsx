import { DesignPage } from "#src/components/design/DesignPage.tsx";
import { LookFixed } from "#src/components/design/FixedPanels.tsx";
import { LookPanel } from "#src/components/design/LookPanel.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string }> }>;

/** How the event looks: a style, its colour, pictures and points, and how much it celebrates (FR-1023, FR-1832, FR-1833). */
export default async function LookPage({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <DesignPage tab="design" fixed={<LookFixed />}>
      <LookPanel />
    </DesignPage>
  ) : null;
}
