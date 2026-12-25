import { AnalyticsPage } from "#src/components/analytics/AnalyticsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** The event's analytics (T-607): the evening as two lines, participation, quests, rewards, and the spreadsheets. */
export default async function AnalyticsRoute({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? <AnalyticsPage language={page.language} /> : null;
}
