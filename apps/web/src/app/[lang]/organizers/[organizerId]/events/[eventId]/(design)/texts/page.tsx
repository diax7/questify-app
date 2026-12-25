import { DesignPage } from "#src/components/design/DesignPage.tsx";
import { WordsFixed } from "#src/components/design/FixedPanels.tsx";
import { WordsPanel } from "#src/components/design/WordsPanel.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string }> }>;

/** What the app calls things: the names in its bar and the event's own words, in Arabic and English (FR-1843, FR-942). */
export default async function WordsPage({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <DesignPage tab="texts" fixed={<WordsFixed />}>
      <WordsPanel />
    </DesignPage>
  ) : null;
}
