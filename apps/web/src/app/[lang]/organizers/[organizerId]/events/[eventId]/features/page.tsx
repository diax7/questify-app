import { FeaturesPage } from "#src/components/event/FeaturesPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string }> }>;

/** The event's features, each on or off (FR-1009), and its day streak. Only the owner may change them; the API says so again. */
export default async function EventFeaturesPage({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? <FeaturesPage language={page.language} /> : null;
}
