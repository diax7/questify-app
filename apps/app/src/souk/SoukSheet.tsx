import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSignal } from "#src/api/signal.ts";
import { Alarm, Button, Problem } from "#src/components/Controls.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Strip } from "#src/components/Strip.tsx";
import { isLive, reviewOffer } from "#src/event/market.ts";
import { PurseChip } from "#src/event/PurseChip.tsx";
import type { ShopReward, ShopView } from "#src/event/shop-api.ts";
import type { ShopActions, Step } from "#src/event/use-shop.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat } from "#src/motion/timing.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { sounds } from "#src/platform/sound.ts";
import { OfferFoot, PassFoot } from "#src/souk/feet.tsx";
import { Offer, Terms } from "#src/souk/Offer.tsx";
import { Pass } from "#src/souk/Pass.tsx";
import { prizeOf, wayTo } from "#src/souk/shelves.ts";
import { Slot } from "#src/souk/Slot.tsx";
import type { Tear } from "#src/souk/tear.ts";

type Open = Readonly<{
  view: ShopView;
  now: number;
  again: () => Promise<void>;
  actions: ShopActions;
  /** The event is over: nothing more can be earned. */
  ended: boolean;
}>;

type OfferStep = Extract<Step, { stage: "offer" }>;
type TicketStep = Extract<Step, { stage: "ticket" }>;

/** The ticket lies there this long after the server has made it; its sound and a tap of the phone come with it. */
const OUT = beat.arrive + beat.reveal;

/** Whether the ticket on the sheet has come out of its slot: one that was just made takes its time. */
function useLanding(made: string | undefined): boolean {
  const moves = useReduceMotion() === false;
  const [landed, setLanded] = useState<string>();
  useEffect(() => {
    if (made === undefined) return undefined;
    const timer = setTimeout(
      () => {
        setLanded(made);
        sounds.cue("win");
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined,
        );
      },
      moves ? OUT : 0,
    );
    return () => clearTimeout(timer);
  }, [made, moves]);
  return made === undefined || landed === made;
}

/**
 * What the sheet holds, the button that stays under it, and what it is called when it is told aloud. `told` when the body
 * says itself why the last call did nothing.
 */
type Held = Readonly<{ title: string; body: ReactNode; foot: ReactNode; told?: true }>;
const NOTHING: Held = { title: "", body: null, foot: null };

/** The prize as the step has it: gone from the shop, another deal than the player looked at, or as it is now. */
function useOffered({ view, now, actions, ended }: Open, step: OfferStep | undefined): Held {
  const { t, language } = useI18n();
  if (step === undefined) return NOTHING;
  const offer = reviewOffer(view, step.reward, now);
  if (offer.stage === "removed") {
    const title = t("rewards.removed");
    return { title, body: <StateView size="section" pose="chest" title={title} />, foot: null };
  }
  const { reward } = offer;
  const title = textIn(reward.name, language);
  if (offer.stage === "changed")
    return {
      title,
      body: <Alarm text={t("market.changed")} />,
      told: true,
      foot: (
        <Button
          label={t("market.details")}
          onPress={() => actions.open({ stage: "offer", reward })}
        />
      ),
    };
  const prize = prizeOf(reward, view, now);
  const terms = step.terms === true && offer.action === "redeem";
  const pin = (wanted: ShopReward | null) => void actions.pin(wanted?.id ?? null);
  const body = terms ? (
    <Terms prize={prize} view={view} />
  ) : (
    <Offer
      prize={prize}
      view={view}
      now={now}
      ended={ended}
      back={step.back === true}
      onPin={actions.pending === null ? pin : undefined}
    />
  );
  if (wayTo(prize, ended) === null) return { title, body, foot: null };
  return { title, body, foot: <OfferFoot {...{ prize, terms, ended, view, now, actions }} /> };
}

/** The ticket on the sheet. One that is no longer in the shop's list has ended. */
function useTicket(
  { view, now, again, actions }: Open,
  { step, landed, tear }: Readonly<{ step: TicketStep | undefined; landed: boolean; tear: Tear }>,
): Held {
  const { t, language } = useI18n();
  if (step === undefined) return NOTHING;
  const mine = view.redemptions.find(({ id }) => id === step.id);
  if (mine === undefined) {
    const title = t("souk.over");
    return {
      title,
      body: <StateView alert size="section" pose="sleep" title={title} />,
      foot: null,
    };
  }
  const live = isLive(mine);
  return {
    title: textIn(mine.name, language),
    body: (
      <Pass
        mine={mine}
        view={view}
        now={now}
        tear={live ? "whole" : tear}
        landed={landed}
        turned={step.out !== undefined}
        onCancel={actions.pending === null ? () => actions.cancel(mine, view) : undefined}
      />
    ),
    foot: live ? <PassFoot {...{ mine, view, now, again, actions }} /> : null,
  };
}

/** The step as the one side of the counter or the other, and whether it takes the place of the other one. */
function sidesOf(step: Step | undefined) {
  if (step?.stage === "offer")
    return { offer: step, ticket: undefined, made: undefined, glides: step.back === true };
  const out = step?.out;
  const made = out === "made" ? step?.id : undefined;
  return { offer: undefined, ticket: step, made, glides: out !== undefined };
}

/**
 * What lies open over the lane: a prize, and the ticket that comes out of the counter when it is reserved. One sheet for
 * both, so the one turns into the other in front of the player.
 */
export function SoukSheet({ tear, ...open }: Open & Readonly<{ tear: Tear }>) {
  const { view, actions } = open;
  const { step, pending, close } = actions;
  const sides = sidesOf(step);
  const landed = useLanding(sides.made);
  const offer = useOffered(open, sides.offer);
  const ticket = useTicket(open, { step: sides.ticket, landed, tear });
  const { title, foot, told } = sides.offer === undefined ? ticket : offer;
  const problem = told ? null : actions.problem;
  return (
    <Sheet
      visible={step !== undefined}
      compact
      busy={pending !== null}
      title={title}
      onClose={close}
      lead={view.shop.state === "closed" ? null : <PurseChip balance={view.balance} />}
      footer={foot === null && problem === null ? null : <Foot {...{ problem, landed, foot }} />}
    >
      <Slot offer={offer.body} ticket={ticket.body} glides={sides.glides} />
    </Sheet>
  );
}

/**
 * The button of the sheet, and why it did nothing, or why it cannot do anything now: the strip that says so on the page is
 * out of sight behind the sheet. It waits until a new ticket lies there.
 */
function Foot({
  problem,
  landed,
  foot,
}: Readonly<{ problem: ShopActions["problem"]; landed: boolean; foot: ReactNode }>) {
  const { t } = useI18n();
  const lost = useSignal() === "lost";
  return (
    <View pointerEvents={landed ? "auto" : "none"} style={[s.foot, !landed && s.hidden]}>
      {lost ? <Strip tone="lost" label={t("state.offline")} /> : <Problem problem={problem} />}
      {foot}
    </View>
  );
}

const s = StyleSheet.create({
  foot: { gap: 10 },
  hidden: { opacity: 0 },
});
