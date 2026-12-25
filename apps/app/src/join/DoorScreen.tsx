import { EXPEDITION as c, formatNumber, type MessageKey } from "@questify/shared";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Arrival } from "#src/components/Arrival.tsx";
import { Button, Problem } from "#src/components/Controls.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { useSceneRoom } from "#src/components/arrival-room.ts";
import { chip } from "#src/event/PurseChip.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { DoorStop } from "#src/join/DoorStop.tsx";
import { EventCard, EventCardBones } from "#src/join/EventCard.tsx";
import { GateScene } from "#src/join/GateScene.tsx";
import type { Door, DoorCard } from "#src/join/door.ts";
import type { DoorView, Stage } from "#src/join/door-view.ts";
import { useDoor, type AtTheDoor } from "#src/join/use-door.ts";
import { letIn, useJoined, type JoinedShow } from "#src/join/use-joined.ts";
import { useWayOn } from "#src/join/use-way-on.ts";
import { EndsOnTap } from "#src/motion/EndsOnTap.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Nudge } from "#src/motion/Nudge.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { useByHand } from "#src/onboarding/use-by-hand.ts";
import { useTyping } from "#src/platform/use-typing.ts";
import { PushExplainer } from "#src/push/PushExplainer.tsx";

/** The purse the welcome points fly into, with all of them in it as soon as the way on is there. */
function WelcomePurse({ show, coin }: Readonly<{ show: JoinedShow; coin: ArtName }>) {
  const { t, language } = useI18n();
  return (
    <Enter when={show.named} rise={0} from={0.9}>
      <Nudge cue={show.ready}>
        <View
          accessible
          accessibilityLabel={`${t("eventHome.balance")} ${formatNumber(show.welcome, language)}`}
          style={s.purse}
        >
          <View ref={show.flight.to} collapsable={false}>
            <Art name={coin} size={24} />
          </View>
          <AppText variant="label" style={s.ink}>
            {formatNumber(show.ready ? show.welcome : 0, language)}
          </AppText>
        </View>
      </Nudge>
    </Enter>
  );
}

const joinLabel = (door: Door, card: DoorCard, full: boolean): MessageKey => {
  if (door.kind === "rehearsal") return "rehearsal.join";
  if (full) return "join.waitlistJoin";
  return card.asks ? "joinCard.request" : "joinCard.join";
};

type AnswerProps = Readonly<{
  door: Door;
  at: AtTheDoor;
  card: DoorCard;
  stage: Stage;
  show: JoinedShow;
  wayOn: Pick<ReturnType<typeof useWayOn>, "busy" | "go" | "next">;
}>;

/** The one button of the card, by where the person stands. */
function Answer({ door, at, card, stage, show, wayOn }: AnswerProps) {
  const { t } = useI18n();
  if (stage === "outside")
    return (
      <>
        <Problem problem={at.state.problem} />
        <Button
          tall={64}
          label={t(joinLabel(door, card, at.state.full))}
          busy={at.state.busy}
          onPress={at.tap}
        />
      </>
    );
  if (stage === "inside") {
    // Its place is kept while the gate opens, and a second tap on "Join" does not fall on it.
    const there = !letIn(at.state.joined) || show.ready;
    return (
      <Enter key="in" when={there}>
        <View pointerEvents={there ? "auto" : "none"} style={s.ways}>
          <Button tall={64} label={t("arrival.goIn")} busy={wayOn.busy} onPress={wayOn.go} />
          {wayOn.next === undefined ? null : (
            <Button kind="quiet" label={t("onboarding.next")} onPress={wayOn.next} />
          )}
        </View>
      </Enter>
    );
  }
  const [label, to] =
    stage === "over"
      ? (["onboarding.explore", "/explore"] as const)
      : (["eventHome.backHome", "/home"] as const);
  return <Button tall={64} label={t(label)} onPress={() => router.replace(to)} />;
}

const SCENES = {
  outside: "outside",
  waiting: "waits",
  queued: "waits",
  over: "past",
  inside: "inside",
} as const satisfies Record<Stage, string>;

/** The event behind the gate, and how the gate stands: closed until the card is there. */
const sceneOf = (view: DoorView) =>
  view.kind === "card"
    ? { event: view.card.face, stage: SCENES[view.stage] }
    : { event: undefined, stage: SCENES.outside };

/** What stands on the page, and the answer under it, for each thing the door can say. */
function partsOf(
  view: DoorView,
  shown: Omit<AnswerProps, "card" | "stage"> & Readonly<{ showRules: boolean }>,
): Readonly<{ body: ReactNode; answer?: ReactNode }> {
  const { at, door } = shown;
  const { state, dispatch } = at;
  switch (view.kind) {
    case "loading":
      return {
        body: <EventCardBones />,
        answer: (
          <Loading>
            <Bone height={64} radius={16} />
          </Loading>
        ),
      };
    case "failed":
      return { body: <Failed onRetry={at.read} /> };
    case "stop":
      return {
        body: (
          <DoorStop
            view={view}
            door={door}
            busy={state.busy || at.reading}
            retry={view.stop === "throttled" ? at.readByTap : at.tap}
            again={() => dispatch({ type: "again" })}
          />
        ),
      };
    case "card":
      return {
        body: <EventCard {...shown} {...view} state={state} dispatch={dispatch} />,
        answer: <Answer {...shown} {...view} />,
      };
  }
}

function DoorPage({
  door,
  at,
  showRules,
  byHand,
}: Readonly<{ door: Door; at: AtTheDoor; showRules: boolean; byHand: boolean }>) {
  const { view, state } = at;
  const room = useSceneRoom("card");
  const typing = useTyping();
  const { event, stage } = sceneOf(view);
  const coin = event?.coin ?? CURRENCY_ART.coin;
  const show = useJoined(state.joined, coin);
  const { explainer, ...wayOn } = useWayOn(door, state.joined, show, {
    eventId: event?.id ?? "",
    byHand,
  });
  const { body, answer } = partsOf(view, { door, at, show, wayOn, showRules });
  return (
    <View ref={show.flight.field} collapsable={false} style={s.page}>
      <Arrival
        back
        end={show.welcome > 0 ? <WelcomePurse show={show} coin={coin} /> : undefined}
        scene={{
          room,
          picture: <GateScene room={room} event={event} stage={stage} />,
          folded: typing || view.kind === "stop" || view.kind === "failed",
        }}
        footer={answer}
      >
        {body}
      </Arrival>
      {show.flight.layer}
      <PushExplainer explainer={explainer} />
    </View>
  );
}

/**
 * The gate of an event (ADR-844): a join link, an invitation and a rehearsal lead to the same screen, and so does the way
 * back from a sign-in. The event is outside while the gate is closed; it opens when the server has let the person in.
 */
export function DoorScreen({
  door,
  showRules = false,
}: Readonly<{ door: Door; showRules?: boolean }>) {
  const at = useDoor(door);
  // Asked out here, where a touch that ends the show does not count as a phone without motion.
  const byHand = useByHand();
  return (
    <EndsOnTap active={letIn(at.state.joined)}>
      <DoorPage door={door} at={at} showRules={showRules} byHand={byHand} />
    </EndsOnTap>
  );
}

const s = StyleSheet.create({
  page: { flex: 1 },
  ways: { gap: 8 },
  purse: chip,
  ink: { color: c.ink },
});
