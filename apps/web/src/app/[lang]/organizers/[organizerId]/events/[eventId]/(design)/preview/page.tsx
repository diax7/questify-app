import { DesignPage } from "#src/components/design/DesignPage.tsx";
import { LookFixed } from "#src/components/design/FixedPanels.tsx";
import { LookPanel } from "#src/components/design/LookPanel.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string }> }>;

/** The event as its players see it (FR-1022): the look, with the phone open from the start where it has no place beside it. */
export default async function PreviewPage({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <DesignPage tab="design" fixed={<LookFixed />}>
      <LookPanel />
    </DesignPage>
  ) : null;
}
