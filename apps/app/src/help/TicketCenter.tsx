import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { HELP_ART, IDEA_ART, TAB_ART } from "#src/art/meaning.ts";
import { Section } from "#src/components/Card.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { PickSheet } from "#src/components/PickSheet.tsx";
import { eventName } from "#src/event/event-name.ts";
import { isolatedName } from "#src/event/full-name.ts";
import { SENDING_OFF_LINES, type SendingOff } from "#src/event/help.ts";
import type { MyEvent } from "#src/event/launch.ts";
import { AskSheet } from "#src/help/AskSheet.tsx";
import { WAYS, cardNeedsEvent, wayOf, type Way } from "#src/help/center.ts";
import type { CenterInitial, CenterSending } from "#src/help/ticket-form.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import type { Read } from "#src/questify/use-read.ts";

export type TicketCenterProps = Readonly<{
  /** The event the center sends to: fixed inside an event, or none from the profile (the player picks one). */
  event: CenterSending | null;
  /** The name of that event; empty while it is not known. */
  name?: string;
  /** The player's events, for the picker when there is no fixed event. */
  events?: Read<readonly MyEvent[]> | undefined;
  initial?: CenterInitial | undefined;
  onSent: () => void;
  onOff: (why: SendingOff) => void;
}>;

const TO_EVENT = WAYS.filter(({ card }) => cardNeedsEvent(card));
const TO_QUESTIFY = WAYS.filter(({ card }) => !cardNeedsEvent(card));

type Choose = Readonly<{ onChoose: (way: Way) => void }>;

function Ways({ ways, onChoose }: Choose & Readonly<{ ways: readonly Way[] }>) {
  const { t } = useI18n();
  return (
    <Rows>
      {ways.map((way) => (
        <Row
          key={way.kind}
          art={HELP_ART[way.kind]}
          title={t(way.title)}
          onPress={() => onChoose(way)}
        />
      ))}
    </Rows>
  );
}

/** Outside an event: the one the requests go to. With a single one there is nothing to choose. */
function useChosenEvent(events: TicketCenterProps["events"]) {
  const { language } = useI18n();
  const [id, setId] = useState<string>();
  const active = events?.data?.filter(({ status }) => status === "active") ?? [];
  const only = active.length === 1 ? active[0] : undefined;
  const event = only ?? active.find((one) => one.id === id);
  const choices = active.map((one) => ({ id: one.id, label: eventName(one, language) }));
  return { event, name: event === undefined ? "" : eventName(event, language), choices, setId };
}

/**
 * The ways to an event's team, under the name of the event: a person knows who reads it before they write. A player of
 * several events says which one in that same place.
 */
function EventWays({
  name,
  theirs: { event, choices, setId },
  onChoose,
}: Choose & Readonly<{ name: string; theirs: ReturnType<typeof useChosenEvent> }>) {
  const { t } = useI18n();
  const [picks, setPicks] = useState(false);
  const pick = () => setPicks(true);
  const several = choices.length > 1;
  const ways = <Ways ways={TO_EVENT} onChoose={onChoose} />;
  const title =
    name === "" ? t("help.replyFrom") : t("me.eventTeam", { event: isolatedName(name) });
  return (
    <>
      {several && name === "" ? (
        <View style={s.team}>
          <Rows>
            <Row art={TAB_ART.event} title={t("help.pickEvent")} onPress={pick} />
          </Rows>
          {ways}
        </View>
      ) : (
        <Section
          title={title}
          action={several ? { label: t("account.change"), onPress: pick } : undefined}
        >
          {ways}
        </Section>
      )}
      <PickSheet
        visible={picks}
        title={t("help.pickEvent")}
        choices={choices}
        chosen={event?.id}
        onChoose={setId}
        onClose={() => setPicks(false)}
      />
    </>
  );
}

/** In the place of the ways to the event's team while it takes nothing. Only that a person left it has to be explained. */
function Closed({ why }: Readonly<{ why: SendingOff }>) {
  const { t } = useI18n();
  const info = why === "not_member" ? t(SENDING_OFF_LINES[why]) : undefined;
  return (
    <Rows>
      <Row art={IDEA_ART.shut} title={t("me.requestsClosed")} info={info} />
    </Rows>
  );
}

/**
 * The ticket center (T-312, F-324, FR-1822): every way to ask, under the team that reads it. A question, a prize, a
 * problem and a report need an event (the fixed one, or one of the player's); while its team takes nothing, one line
 * stands in their place. App problem and Suggestion go to Questify and are always on.
 */
export function TicketCenter({
  event,
  name = "",
  events,
  initial,
  onSent,
  onOff,
}: TicketCenterProps) {
  const { t } = useI18n();
  const [way, setWay] = useState(() => wayOf(initial));
  const [open, setOpen] = useState(way !== null);
  const theirs = useChosenEvent(events);
  const goOn = (eventId: string, { card, kind }: Way) => {
    setOpen(false);
    router.push(`/event/${eventId}/help?card=${card}&kind=${kind}`);
  };
  const choose = (chosen: Way) => {
    if (event === null && cardNeedsEvent(chosen.card) && theirs.event !== undefined)
      return goOn(theirs.event.id, chosen);
    setWay(chosen);
    setOpen(true);
  };
  const off = event?.sendingOff ?? null;
  return (
    <>
      {off === null ? (
        <EventWays name={event === null ? theirs.name : name} theirs={theirs} onChoose={choose} />
      ) : (
        <Closed why={off} />
      )}
      <Section title={t("help.replyFromQuestify")}>
        <Ways ways={TO_QUESTIFY} onChoose={choose} />
      </Section>
      {way === null ? null : (
        <AskSheet
          key={way.kind}
          way={way}
          visible={open}
          onClose={() => setOpen(false)}
          event={event}
          events={events}
          initial={initial}
          onPick={(eventId) => goOn(eventId, way)}
          onSent={onSent}
          onOff={onOff}
        />
      )}
    </>
  );
}

const s = StyleSheet.create({ team: { gap: 10 } });
