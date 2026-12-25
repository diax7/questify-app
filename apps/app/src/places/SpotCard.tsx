import { EXPEDITION as c, tierKey, type MemberSession } from "@questify/shared";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { IDEA_ART, SESSION_ART, questArt } from "#src/art/meaning.ts";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { sessionTime } from "#src/event/agenda.ts";
import { QuestFacts } from "#src/event/QuestFacts.tsx";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Sign } from "#src/places/Pin.tsx";
import type { Spot, SpotQuest } from "#src/places/spots.ts";
import { Disc, Worth } from "#src/trail/Stop.tsx";

const LEAD = 52;

/** The picture of a quest: what waits, or the seal it gave. */
export const QuestLead = ({ quest, size }: Readonly<{ quest: SpotQuest; size: number }>) =>
  quest.view.look === "done" ? (
    <Art name={questArt(quest.type).seal} size={size} />
  ) : (
    <Disc type={quest.type} view={quest.view} size={size} />
  );

/** What a card starts with: its picture, its name and the facts under it. */
function Head({
  lead,
  name,
  children,
}: Readonly<{ lead: ReactNode; name: string; children?: ReactNode }>) {
  return (
    <View style={s.head}>
      {lead}
      <View style={s.words}>
        <AppText variant="title" accessibilityRole="header" style={s.name}>
          {name}
        </AppText>
        {children}
      </View>
    </View>
  );
}

const Here = ({ here }: Pick<Spot, "here">) => {
  const { t } = useI18n();
  return here ? <Tag label={t("mapsView.here")} tone="good" icon="navigate" /> : null;
};

const Details = ({ text }: Readonly<{ text: string }>) =>
  text === "" ? null : (
    <AppText muted style={s.details}>
      {text}
    </AppText>
  );

type InEvent = Readonly<{ eventId: string }>;

/** How a quest is opened: from a tab of the event, or from a page that lies over the tabs. */
type Opened = Readonly<{ open?: typeof openWay }>;

/** One quest with room for itself: the same words as its stop on the trail, and the way to its page. */
export function QuestCard({
  quest,
  at: { name, details, here } = { name: quest.view.title, details: "", here: false },
  eventId,
  open = openWay,
}: InEvent &
  Opened &
  Readonly<{
    quest: SpotQuest;
    /** Its pin on a map. */
    at?: Pick<Spot, "name" | "details" | "here">;
  }>) {
  const { t } = useI18n();
  const { free, view, facts } = quest;
  return (
    <>
      <Head lead={<QuestLead quest={quest} size={LEAD} />} name={name}>
        <Worth view={view} />
        {facts === null ? null : <QuestFacts quest={facts} whole />}
        <Here here={here} />
      </Head>
      <Details text={details} />
      <Button
        kind={free ? "primary" : "quiet"}
        label={t(free ? "town.start" : "mapsView.openQuest")}
        onPress={() => open("quest", eventId, quest.id)}
      />
    </>
  );
}

/** A quest as one line, and the way to its page. */
export const QuestLine = ({
  quest,
  eventId,
  open = openWay,
}: InEvent & Opened & Readonly<{ quest: SpotQuest }>) => (
  <Row
    lead={<QuestLead quest={quest} size={44} />}
    title={quest.view.title}
    label={quest.view.said}
    facts={<Worth view={quest.view} />}
    onPress={() => open("quest", eventId, quest.id)}
  />
);

/** The quests at a place, each a way to its page. */
export function QuestRows({
  quests,
  eventId,
}: InEvent & Readonly<{ quests: readonly SpotQuest[] }>) {
  return (
    <Rows>
      {quests.map((quest) => (
        <QuestLine key={quest.id} quest={quest} eventId={eventId} />
      ))}
    </Rows>
  );
}

/** What is on at a place today. */
function SessionRows({
  sessions,
  zone,
  eventId,
}: InEvent & Readonly<{ sessions: readonly MemberSession[]; zone: string }>) {
  const { language } = useI18n();
  return (
    <Rows>
      {sessions.map((session) => (
        <Row
          key={session.id}
          art={SESSION_ART[session.kind]}
          title={textIn(session.title, language)}
          note={sessionTime(session, zone, language).hours}
          onPress={() =>
            router.push({
              pathname: "/event/[eventId]/agenda",
              params: { eventId, session: session.id },
            })
          }
        />
      ))}
    </Rows>
  );
}

export type AtPlace = Readonly<{
  quests: readonly SpotQuest[];
  sessions: readonly MemberSession[];
  zone: string;
}>;

/** The card of a place: what the organizer wrote of it, and what there is to do there. */
function PlaceCard({ spot, at, eventId }: InEvent & Readonly<{ spot: Spot; at: AtPlace }>) {
  const { t } = useI18n();
  const { face, name, here, details, desk } = spot;
  const lead = desk ? (
    <Art name={IDEA_ART.prizeDesk} size={LEAD} />
  ) : (
    <Sign face={face} size={LEAD - 6} />
  );
  return (
    <>
      <Head lead={lead} name={name}>
        <Here here={here} />
        {face.sponsor === undefined ? null : (
          <Tag label={t(tierKey(face.sponsor.tier))} tone="hot" />
        )}
      </Head>
      <Details text={details} />
      <QuestRows quests={at.quests} eventId={eventId} />
      <SessionRows sessions={at.sessions} zone={at.zone} eventId={eventId} />
      {desk ? (
        <Button kind="quiet" label={t("nav.rewards")} onPress={() => openWay("rewards", eventId)} />
      ) : null}
    </>
  );
}

/** What is known of one pin, on a card of paper. `lifted` is the one that was chosen on a page that shows them all. */
export function SpotCard({
  spot,
  at,
  eventId,
  lifted = false,
}: InEvent & Readonly<{ spot: Spot; at: AtPlace; lifted?: boolean }>) {
  return (
    <Card tone={lifted ? "glow" : "ivory"} style={s.card}>
      {spot.quest === null ? (
        <PlaceCard spot={spot} at={at} eventId={eventId} />
      ) : (
        <QuestCard at={spot} quest={spot.quest} eventId={eventId} />
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  card: { gap: 12, borderColor: c.edge },
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  words: { flex: 1, gap: 4 },
  name: { fontSize: 19, lineHeight: 28 },
  details: { fontSize: 15, lineHeight: 23, color: c.shade },
});
