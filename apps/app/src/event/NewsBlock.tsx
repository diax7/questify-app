import type { MemberAnnouncement } from "@questify/shared";
import { router } from "expo-router";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { useClock } from "#src/event/use-clock.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

/** What the organizer announced last (FR-807), the newest first; a tap reads them all. */
export function NewsBlock({
  eventId,
  news,
  zone,
}: Readonly<{ eventId: string; news: readonly MemberAnnouncement[]; zone: string }>) {
  const { t, language } = useI18n();
  const now = useClock();
  const open = () => router.push(`/event/${eventId}/announcements`);
  return (
    <Section
      title={t("announcements.title")}
      action={{ label: t("announcements.seeAll"), onPress: open }}
    >
      <Rows>
        {news.map((one) => (
          <Row
            key={one.id}
            art={IDEA_ART.announcement}
            title={textIn(one.title, language)}
            note={textIn(one.body, language)}
            facts={
              <AppText muted style={{ fontSize: 13, lineHeight: 20 }}>
                {whenText(one.sentAt, now, zone, language)}
              </AppText>
            }
            onPress={open}
          />
        ))}
      </Rows>
    </Section>
  );
}
