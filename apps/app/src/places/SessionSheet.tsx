import { formatNumber, joinList, type MemberSession } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { SESSION_ART, TAB_ART, pictureKind, questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { offerOf, seatsLeftOf, statusKeyOf } from "#src/event/agenda.ts";
import type { VenuePlace } from "#src/event/maps.ts";
import { questsOf } from "#src/event/quest-list.ts";
import { useZone } from "#src/event/use-zone.ts";
import { leaveFor } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Moved } from "#src/places/agenda-memory.ts";
import { MovedTag, PointsTag, Shut, YourMark } from "#src/places/SessionCard.tsx";
import { sessionWhen } from "#src/places/day.ts";
import type { Question, Seat } from "#src/places/use-agenda.ts";
import { ReportButton } from "#src/questify/ReportButton.tsx";

type Shown = Readonly<{
  eventId: string;
  session: MemberSession;
  moved: Moved | undefined;
  /** The pin of its place, when a map has one of that name. */
  place: VenuePlace | null | undefined;
}>;

/** How the player stands with it, and what is left. */
function State({ session, moved }: Pick<Shown, "session" | "moved">) {
  const { t, language } = useI18n();
  const left = seatsLeftOf(session);
  return (
    <View style={s.tags}>
      <MovedTag moved={moved} />
      <YourMark session={session} />
      {statusKeyOf(session) === "agenda.open" ? (
        <Tag tone="good" icon="people-outline" label={t("agenda.open")} />
      ) : null}
      <PointsTag session={session} />
      <Shut session={session} />
      {left === null || left === 0 ? null : (
        <Tag
          icon="people-outline"
          label={t("agenda.seatsLeft", { count: formatNumber(left, language) })}
        />
      )}
    </View>
  );
}

/** The quest that belongs to a session, with its picture from the trail. */
function LinkedQuest({
  eventId,
  quest,
}: Pick<Shown, "eventId"> & Readonly<{ quest: NonNullable<MemberSession["quest"]> }>) {
  const { language } = useI18n();
  const known = questsOf(eventId)
    ?.categories.flatMap(({ quests }) => quests)
    .find(({ id }) => id === quest.id);
  return (
    <Row
      art={known === undefined ? TAB_ART.quests : questArt(pictureKind(known)).icon}
      title={textIn(quest.title, language)}
      onPress={() => leaveFor("quest", eventId, quest.id)}
    />
  );
}

/** When, where, by whom. The place leads to its pin, and a seat to the code the door asks for. */
function Facts({ eventId, session, place }: Shown) {
  const { t, language } = useI18n();
  const where = textIn(session.place, language);
  const toMap = () =>
    router.push({
      pathname: "/event/[eventId]/maps",
      params: { eventId, map: place?.map, pin: place?.pin },
    });
  return (
    <Rows>
      <Row art={SESSION_ART[session.kind]} {...sessionWhen(session, useZone(), language)} />
      {where === "" ? null : (
        <Row
          icon="location-outline"
          title={where}
          label={place ? t("agenda.showPlace", { place: where }) : undefined}
          onPress={place ? toMap : undefined}
        />
      )}
      {session.speakers.length === 0 ? null : (
        <Row icon="mic-outline" title={joinList(session.speakers, language)} />
      )}
      {session.quest === null ? null : <LinkedQuest eventId={eventId} quest={session.quest} />}
      {session.registered && !session.checkedIn ? (
        <Row icon="qr-code-outline" title={t("myQr.title")} onPress={() => router.push("/my-qr")} />
      ) : null}
    </Rows>
  );
}

/** Take a seat or give it back. */
function Offer({
  session,
  seat,
  gives,
}: Pick<Shown, "session"> & Readonly<{ seat: Seat; gives: boolean }>) {
  const { t } = useI18n();
  const { id } = session;
  const busy = seat.busy === id;
  return gives ? (
    <Button
      kind="quiet"
      label={t("agenda.cancel")}
      busy={busy}
      onPress={() => seat.askCancel(id)}
    />
  ) : (
    <Button label={t("places.register")} busy={busy} onPress={() => seat.register(id)} />
  );
}

/** The words of a question and of its two answers. */
function useQuestion(session: MemberSession, question: Question | null) {
  const { t, language } = useI18n();
  if (question === null) return null;
  return question.kind === "cancel"
    ? {
        kind: "danger" as const,
        title: t("agenda.cancelTitle"),
        body: t("agenda.cancelBody", { title: textIn(session.title, language) }),
        yes: t("agenda.cancel"),
        no: t("agenda.keep"),
      }
    : {
        kind: "primary" as const,
        title: t("agenda.overlapTitle"),
        body: t("agenda.overlapBody", { titles: question.titles }),
        yes: t("agenda.overlapConfirm"),
        no: t("common.cancel"),
      };
}

type Frame = Readonly<{ visible: boolean; seat: Seat; onClose: () => void }>;

/** What was refused or lost, said over everything else. */
const Refused = ({ id, seat }: Readonly<{ id: string; seat: Seat }>) =>
  seat.problem?.id === id ? <Alarm text={seat.problem.text} /> : null;

/** A session's own page: everything that is known of it, and the seat. */
function Its({ visible, seat, onClose, ...shown }: Shown & Frame) {
  const { language } = useI18n();
  const { session } = shown;
  const description = textIn(session.description, language);
  const offer = offerOf(session);
  const open = offer === "register" || offer === "cancel";
  return (
    <Sheet
      visible={visible}
      title={textIn(session.title, language)}
      busy={seat.busy === session.id}
      onClose={onClose}
      footer={open ? <Offer session={session} seat={seat} gives={offer === "cancel"} /> : null}
    >
      <State session={session} moved={shown.moved} />
      <Refused id={session.id} seat={seat} />
      <Facts {...shown} />
      {description === "" ? null : (
        <AppText own style={s.about}>
          {description}
        </AppText>
      )}
      <View style={s.report}>
        <ReportButton subject={{ kind: "session", targetId: session.id }} />
      </View>
    </Sheet>
  );
}

/** Everything about one session. What has to be asked first is asked in the same sheet. */
export function SessionSheet(props: Shown & Frame) {
  const { session, seat, visible, onClose } = props;
  const { id } = session;
  const asked = useQuestion(session, seat.question?.id === id ? seat.question : null);
  if (asked === null) return <Its {...props} />;
  const busy = seat.busy === id;
  return (
    <Sheet
      visible={visible}
      title={asked.title}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <Button kind={asked.kind} label={asked.yes} busy={busy} onPress={seat.yes} />
          <Button kind="quiet" label={asked.no} disabled={busy} onPress={seat.no} />
        </>
      }
    >
      <Refused id={id} seat={seat} />
      <AppText>{asked.body}</AppText>
    </Sheet>
  );
}

const s = StyleSheet.create({
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  about: { fontSize: 16, lineHeight: 26 },
  report: { alignItems: "flex-start" },
});
