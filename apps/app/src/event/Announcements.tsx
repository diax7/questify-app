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

/** The brass horn that pins the newest one to the page, how far it stands over the paper's edge, and its room there. */
const PIN = { size: 34, over: 16, room: 40 } as const;

/** Pressed in at the upper end of the paper, a moment after it has come; it opens outwards in both languages. */
function Pin() {
  const { rtl } = useI18n();
  return (
    <Enter rise={0} from={0.5} index={4} style={s.pin}>
      <View style={s.touches} />
      <Art name={IDEA_ART.announcement} size={PIN.size} style={rtl && s.turned} />
    </Enter>
  );
}

/** One announcement with all it says, when it came, and the way to report it (FR-1411). The newest is pinned up. */
function Announcement({
  said: { id, title, body, sentAt },
  newest,
  now,
}: Readonly<{ said: MemberAnnouncement; newest: boolean; now: number }>) {
  const { language } = useI18n();
  const zone = useZone();
  return (
    <View style={newest && s.pinned}>
      <Card>
        <AppText
          own
          variant="title"
          accessibilityRole="header"
          style={[s.title, newest && s.besidePin]}
        >
          {textIn(title, language)}
        </AppText>
        <AppText own>{textIn(body, language)}</AppText>
        <View style={s.foot}>
          <AppText muted style={s.time}>
            {whenText(sentAt, now, zone, language)}
          </AppText>
          <ReportButton subject={{ kind: "announcement", targetId: id }} />
        </View>
      </Card>
      {newest ? <Pin /> : null}
    </View>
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
  // The page ends right over its first card, and would cut the pin.
  pinned: { marginTop: PIN.over - 2 },
  pin: { position: "absolute", top: -PIN.over, end: 14, width: PIN.size, height: PIN.size },
  // Where the horn lies on the paper: only its soft shadow is seen.
  touches: {
    position: "absolute",
    top: 18,
    start: 6,
    end: 5,
    height: 2,
    borderRadius: 1,
    boxShadow: "0 3px 5px 1px #5A3A1447",
  },
  turned: { transform: [{ scaleX: -1 }] },
  besidePin: { paddingEnd: PIN.room },
  title: { fontSize: 19, lineHeight: 29 },
  foot: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: -8 },
  time: { flex: 1, fontSize: 14, lineHeight: 22 },
});
