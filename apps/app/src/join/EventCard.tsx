import { EXPEDITION as c, type MessageKey } from "@questify/shared";
import { useEffect } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { RehearsalStrip } from "#src/components/RehearsalStrip.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { CardConsent } from "#src/join/CardConsent.tsx";
import { CardFacts, hasFacts, statusOf } from "#src/join/CardFacts.tsx";
import { CardFields, asksFullName } from "#src/join/CardFields.tsx";
import { QuestsLink, RulesRow } from "#src/join/CardMore.tsx";
import { CardWins } from "#src/join/CardWins.tsx";
import type { Door, DoorCard } from "#src/join/door.ts";
import type { DoorEvent, DoorState, Stage } from "#src/join/door-view.ts";
import { letIn, type JoinedShow } from "#src/join/use-joined.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { Fold } from "#src/motion/Fold.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";

/** Long names take a smaller size, so they stay on two or three lines; and all of them on a low phone. */
const sizeOf = (words: string, low: boolean) => {
  const fontSize = words.length <= 16 && !low ? 31 : words.length <= 30 ? 26 : 22;
  return { fontSize, lineHeight: Math.round(fontSize * 1.38) };
};

/** What a stage says instead of the event's name, which then stands above it. */
const SAID: Partial<Record<Stage, MessageKey>> = {
  waiting: "eventHome.waitingTitle",
  queued: "eventHome.waitlistTitle",
  over: "eventHome.ended",
};

/** The largest words of the page: the event's name, or how the person stands with it now. */
function Headline({ card, stage }: Readonly<{ card: DoorCard; stage: Stage }>) {
  const { t, language } = useI18n();
  const { height } = useWindowDimensions();
  const name = textIn(card.face.name, language);
  const key = SAID[stage];
  const words = key === undefined ? name : t(key);
  return (
    // The box stays while its words change, so a screen reader reads the new ones out.
    <View accessibilityLiveRegion="polite">
      <Enter key={words} style={[s.headline, key !== undefined && s.apart]}>
        {key === undefined ? null : (
          <AppText variant="label" muted style={s.above}>
            {name}
          </AppText>
        )}
        <AppText
          accessibilityRole="header"
          variant="display"
          maxFontSizeMultiplier={1.4}
          style={[s.centre, sizeOf(words, height < LOW)]}
        >
          {words}
        </AppText>
      </Enter>
    </View>
  );
}

/**
 * Over the name: how the person came to it, and whether it is on. When they are let in "You're in" takes that place, so
 * nothing under it moves. There is no room for it where it has nothing to say, as in a rehearsal.
 */
function Tags({
  door,
  card,
  stage,
  named,
}: Readonly<{ door: Door; card: DoorCard; stage: Stage; named: boolean }>) {
  const i18n = useI18n();
  const status = statusOf(card.face, i18n);
  const invited = door.kind === "invite";
  const inside = stage === "inside";
  return (
    <Fold open={inside || (stage === "outside" && (invited || status !== null))}>
      <View accessibilityLiveRegion="polite" style={s.tags}>
        {inside && named ? (
          <Enter key="in" rise={0} from={0.8}>
            <Tag tone="good" icon="checkmark-circle-outline" label={i18n.t("arrival.inside")} />
          </Enter>
        ) : (
          <>
            {invited ? (
              <Tag tone="hot" icon="mail-open-outline" label={i18n.t("invitations.title")} />
            ) : null}
            {status === null ? null : <Tag {...status} />}
          </>
        )}
      </View>
    </Fold>
  );
}

/** Goes back to the top of the page when the show begins there. */
function ToTop({ when }: Readonly<{ when: boolean }>) {
  const bring = useBring();
  useEffect(() => {
    if (when) bring(null);
  }, [when, bring]);
  return null;
}

/**
 * What a person answers, looks forward to and reads before they join, in this order: a field that is needed is on the
 * screen before the button is tapped. It folds away once they have joined.
 */
function Asks({
  card: { card, more, rules },
  state,
  dispatch,
  showRules,
}: Readonly<{
  card: DoorCard;
  state: DoorState;
  dispatch: (event: DoorEvent) => void;
  showRules: boolean;
}>) {
  const { language } = useI18n();
  return (
    <View style={s.asks}>
      <CardFields
        fields={rules.fields}
        nameSeenBy={card?.nameNotice?.text[language]}
        typed={state.typed}
        pointed={state.pointed}
        onType={(field, value) => dispatch({ type: "typed", field, value })}
      />
      {more === null ? null : <CardWins wins={more.wins} />}
      {card === null ? null : (
        <CardConsent card={card} asksName={rules.fields.some(asksFullName)} />
      )}
      {more?.rules === true ? <RulesRow code={more.code} open={showRules} /> : null}
    </View>
  );
}

type EventCardProps = Readonly<{
  door: Door;
  card: DoorCard;
  stage: Stage;
  state: DoorState;
  dispatch: (event: DoorEvent) => void;
  show: JoinedShow;
  /** The person came for the rules: they are open from the start (R1). */
  showRules: boolean;
}>;

/** The welcome points on the card: what the event promises, and after the join what it gave, until they fly. */
function welcomeOn({ card, stage, state, show }: EventCardProps) {
  if (state.joined !== undefined)
    return show.welcome === 0 ? null : { points: show.welcome, there: !show.landed };
  const points = card.rules.welcomePoints ?? 0;
  return stage !== "outside" || points === 0 ? null : { points, there: true };
}

/** When and where, what a person gets for coming, and what there is to do. */
function Facts(props: EventCardProps) {
  const { card, stage, show } = props;
  const welcome = welcomeOn(props);
  const quests = card.more?.quests ?? null;
  if (welcome === null && quests === null && !hasFacts(card)) return null;
  return (
    <Card style={s.facts}>
      <CardFacts
        card={card}
        locks={stage === "outside"}
        welcome={welcome}
        from={show.flight.from}
      />
      {card.more === null || quests === null ? null : (
        <Fold open={stage === "outside"}>
          <QuestsLink code={card.more.code} kinds={quests} />
        </Fold>
      )}
    </Card>
  );
}

/**
 * The one card of an event before a person is in it, for a join link, an invitation and a rehearsal (ADR-844): its name,
 * when and where it is, what there is to do and to win, what the organizer will see and asks.
 */
export function EventCard(props: EventCardProps) {
  const { door, card, stage, state, dispatch, show, showRules } = props;
  return (
    <View style={s.card}>
      <ToTop when={state.joined !== undefined} />
      <RehearsalStrip shown={door.kind === "rehearsal"} />
      <View>
        <Tags door={door} card={card} stage={stage} named={show.named || !letIn(state.joined)} />
        <Headline card={card} stage={stage} />
      </View>
      <Facts {...props} />
      <View style={s.wide}>
        <Fold open={stage === "outside"}>
          <Asks card={card} state={state} dispatch={dispatch} showRules={showRules} />
        </Fold>
      </View>
    </View>
  );
}

/** The card while it is on its way, in its own shape. */
export function EventCardBones() {
  return (
    <View style={s.card}>
      <Loading>
        <View style={s.bones}>
          <Bone width={96} height={26} radius={13} />
          <Bone width="78%" height={36} />
        </View>
        <Bone height={152} radius={20} />
        <Bone height={150} radius={20} />
      </Loading>
    </View>
  );
}

/** Below this height a phone shows what can be won only with smaller words above it. */
const LOW = 700;
/** Between the parts of the card. */
const GAP = 12;
/** Room for the shadows of the cards inside a part that folds, which cuts at its edges. */
const AIR = 18;

const s = StyleSheet.create({
  // The foot of the picture is soft, so the words begin close under it.
  card: { gap: GAP, marginTop: -12 },
  headline: { alignItems: "center", gap: 4 },
  // The name of the event stands 24 under the picture while a person waits.
  apart: { paddingTop: 20 },
  above: { fontSize: 15, lineHeight: 23, textAlign: "center" },
  centre: { textAlign: "center", letterSpacing: -0.35, color: c.ink },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    minHeight: 32,
    paddingBottom: 6,
  },
  facts: { gap: 0, paddingTop: 8, paddingBottom: 4 },
  wide: { marginHorizontal: -AIR, marginTop: -4 },
  asks: { gap: GAP, paddingHorizontal: AIR, paddingTop: 4, paddingBottom: AIR },
  bones: { alignItems: "center", gap: 6 },
});
