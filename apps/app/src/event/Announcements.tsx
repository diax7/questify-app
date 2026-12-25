import type { MemberAnnouncement } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { fetchAnnouncements } from "#src/event/announcements.ts";
import { useKnownAround } from "#src/event/around.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventPage } from "#src/event/EventScreen.tsx";
import { useClock } from "#src/event/use-clock.ts";
import { useZone } from "#src/event/use-zone.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { ReportButton } from "#src/questify/ReportButton.tsx";
import { useRead } from "#src/questify/use-read.ts";

/** As many as the server sends at once. */
const MOST = 50;

/** The horn of the newest one. A title of one or two lines stands in its middle, a longer one beside it from the top. */
const HORN = 56;

/** One announcement with all it says, when it came, and the way to report it (FR-1411). The newest has the horn. */
function Announcement({
  said: { id, title, body, sentAt },
  newest,
  now,
}: Readonly<{ said: MemberAnnouncement; newest: boolean; now: number }>) {
  const { language } = useI18n();
  const zone = useZone();
  return (
    <Card tone={newest ? "glow" : "ivory"}>
      <View style={s.head}>
        {newest ? <Art name={IDEA_ART.announcement} size={HORN} /> : null}
        <View style={[s.beside, newest && s.besideHorn]}>
          <AppText variant="title" accessibilityRole="header" style={s.title}>
            {textIn(title, language)}
          </AppText>
        </View>
      </View>
      <AppText>{textIn(body, language)}</AppText>
      <View style={s.foot}>
        <AppText muted style={s.time}>
          {whenText(sentAt, now, zone, language)}
        </AppText>
        <ReportButton subject={{ kind: "announcement", targetId: id }} />
      </View>
    </Card>
  );
}

/** Everything the organizer announced (FR-807), the newest first. A new one comes in while the page is open. */
export function AnnouncementsScreen() {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const now = useClock();
  const minute = Math.floor(now / 60_000);
  const read = useRead(() => fetchAnnouncements(api.session, eventId, MOST), [eventId, minute]);
  // Home has read the newest already: they stand here at once, until the whole list is there.
  const known = useKnownAround(eventId)?.news ?? [];
  const data = read.data ?? (known.length > 0 ? known : null);
  return (
    <EventPage title={t("announcements.title")} scroll pull={read}>
      <Loaded read={{ ...read, data }}>
        {(all) =>
          all.length === 0 ? (
            <StateView art={IDEA_ART.announcement} title={t("announcements.empty")} />
          ) : (
            all.map((said, index) => (
              <Enter key={said.id} index={index}>
                <Announcement said={said} newest={index === 0} now={now} />
              </Enter>
            ))
          )
        }
      </Loaded>
    </EventPage>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", gap: 12 },
  beside: { flex: 1, justifyContent: "center" },
  besideHorn: { minHeight: HORN },
  title: { fontSize: 19, lineHeight: 29 },
  foot: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: -8 },
  time: { flex: 1, fontSize: 14, lineHeight: 22 },
});
