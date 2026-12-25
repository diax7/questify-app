import { MESSAGES, termFor, type LocalizedText } from "@questify/shared";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { useEvent, useTerms } from "#src/event/EventContext.tsx";
import {
  counts,
  currentOffer,
  isLive,
  reservedOf,
  spendableIn,
  withPurchase,
  withReturned,
} from "#src/event/market.ts";
import { usePickupClock, type Turns } from "#src/event/PickupPassClock.ts";
import { asksBalance, settleBalance } from "#src/event/purse.ts";
import {
  cancelRedemption,
  fetchShop,
  keepShop,
  noAnswer,
  reserveReward,
  setGoal,
  startCollect,
  type MyRedemption,
  type NotDone,
  type ShopAnswer,
  type ShopReward,
  type ShopView,
} from "#src/event/shop-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { showAlert } from "#src/platform/alert.ts";

/** A lost read is tried again this soon, twice; after that the next look or the returning connection brings it. */
const AGAIN_AFTER_MS = [1_000, 3_000] as const;

/** When a prize opens or ends the shop only looks different; when the desk or the shop itself does, the server says so. */
const turnsOf = ({ shop, rewards }: ShopView): Turns => ({
  draws: rewards.flatMap(({ opensAt, closesAt }) => [opensAt, closesAt]),
  reads: [
    shop.closesAt,
    ...(shop.desk.hours ?? []).flatMap(({ opensAt, closesAt }) => [opensAt, closesAt]),
  ],
});

const asItIs = (view: ShopView): ShopView => view;

/**
 * An event's shop with the player's reservations, read whenever they look at it (`useFresh`) and after a payment made over
 * it. `confirm` shows at once what a call of the player's own has changed, by the server's answer to that call, and reads
 * the list that goes with it; it tells whether that list came.
 */
export function useShop(eventId: string) {
  const { paidCount } = useEvent();
  const [answer, setAnswer] = useState<ShopAnswer>();
  const [lost, setLost] = useState(0);
  const latest = useRef(0);
  /** Whether an answer came. */
  const read = useCallback(async (): Promise<boolean> => {
    // Only the latest read counts: one that began before a purchase would bring the points back.
    const ticket = ++latest.current;
    const noteBalance = asksBalance();
    const next = await fetchShop(api.session, eventId);
    const came = !noAnswer(next);
    if (ticket !== latest.current) return came;
    if (next.kind === "signed_out") {
      router.replace("/home");
      return came;
    }
    setAnswer((now) => keepShop(now, next));
    if (next.kind === "shop") noteBalance(eventId, spendableIn(next.view));
    setLost((times) => (came ? 0 : times + 1));
    return came;
    // `paidCount` is a reason to read again, not a part of the question.
  }, [eventId, paidCount]);
  const again = useFresh(read);
  useEffect(() => {
    const wait = AGAIN_AFTER_MS[lost - 1];
    if (wait === undefined) return undefined;
    const timer = setTimeout(() => void again(), wait);
    return () => clearTimeout(timer);
  }, [lost, again]);

  const confirm = (change: (view: ShopView) => ShopView = asItIs): Promise<boolean> => {
    setAnswer((now) => (now?.kind === "shop" ? { ...now, view: change(now.view) } : now));
    setLost(0);
    return read();
  };
  const view = answer?.kind === "shop" ? answer.view : undefined;
  const waiting = view?.redemptions.filter((item) => item.status === "reserved") ?? [];
  const now = usePickupClock(waiting, again, view && turnsOf(view));
  return { answer, view, now, again, confirm };
}

type Shop = ReturnType<typeof useShop>;

export type ShopPending = "reserve" | "cancel" | "pin" | "collect" | null;

/** Whether the shop's list shows that a call was done after all. */
type Shows = (shop: ShopView) => boolean;
/**
 * Why the last call did nothing. After a lost answer nobody can say that, nor after a no to a wish that was sent before: the
 * first one may have been granted. Then the words only stand until the list `shows` it.
 */
type Why = Readonly<{ words: LocalizedText; shows?: Shows }>;

/** A synchronous guard also covers repeated taps in the frame before the pending state is drawn. */
function useRequest(shop: ShopView | undefined) {
  const [pending, setPending] = useState<ShopPending>(null);
  const [why, setWhy] = useState<Why | null>(null);
  const sending = useRef(false);

  const run = async (action: Exclude<ShopPending, null>, send: () => Promise<void>) => {
    if (sending.current) return;
    sending.current = true;
    setPending(action);
    setWhy(null);
    try {
      await send();
    } finally {
      sending.current = false;
      setPending(null);
    }
  };

  const failed = (result: NotDone, shows: Shows, sentBefore: boolean) => {
    if (result.kind === "signed_out") return router.replace("/home");
    const decided = result.kind === "refused";
    const words = result.problem ?? MESSAGES[decided ? "error.generic" : "signIn.offline"];
    setWhy(decided && !sentBefore ? { words } : { words, shows });
  };
  /** The words of a plain no go with the sheet they stood in; what nobody can say yet stays until the list shows it. */
  const forget = useCallback(() => setWhy((last) => (last?.shows ? last : null)), []);
  // For good, so that nothing that changes in the shop later brings them back.
  if (shop !== undefined && why?.shows?.(shop) === true) setWhy(null);
  return { run, sending, pending, problem: why?.words ?? null, setWhy, failed, forget };
}

/**
 * Tells the server which prize the player saves for, or that it is none any more, and shows what it answers. A wish waits for
 * the one before it, so the last one is the one that stays.
 */
function useGoalWish(eventId: string, confirm: Shop["confirm"]) {
  const last = useRef<Promise<unknown>>(undefined);
  return (rewardId: string | null) => {
    const before = last.current;
    const send = async () => {
      await before;
      const result = await setGoal(api.session, eventId, rewardId);
      if (result.kind === "done") {
        void confirm((shop) => ({ ...shop, goalRewardId: result.goalRewardId }));
      }
      return result;
    };
    const wish = send();
    last.current = wish;
    return wish;
  };
}

/** A wish for a prize that nobody can say was granted. */
type Wish = Readonly<{
  /** The next tap sends it again, so the prize is not paid twice. */
  key: string;
  /** The one the player agreed to. */
  price: number;
  /** The tickets of this prize the player had before it. */
  before: readonly string[];
}>;

const idsOf = (view: ShopView, rewardId: string): readonly string[] =>
  reservedOf(view, rewardId).map(({ id }) => id);

/** The ticket a wish has brought: one of its prize that was not there before it. */
const broughtBy = ({ before }: Wish, rewardId: string, shop: ShopView): MyRedemption | undefined =>
  reservedOf(shop, rewardId).find(({ id }) => !before.includes(id));

/** What a tap asks for: the wish nobody could say was granted, or a new one. At another price that one can take nothing. */
const wishFor = (asked: Wish | undefined, { id, price }: ShopReward, view: ShopView): Wish =>
  asked?.price === price ? asked : { key: randomUuid(), price, before: idsOf(view, id) };

/**
 * The wishes whose answer was lost, by prize. One that is sent again gets the first answer once more, which tells how things
 * were then. So from the loss on the shop's list has the word: when it shows a ticket that was not there before, the wish was
 * granted, and the next tap is a new one. Until then every tap sends its key, also after a refusal: the server has set the
 * key free with it, or it was given before anybody looked at the key.
 */
function useLostWishes(
  shop: ShopView | undefined,
  onGranted: (mine: MyRedemption, shop: ShopView) => void,
) {
  const lost = useRef(new Map<string, Wish>());
  // After every drawing, so the list that shows it is not missed, whenever it came.
  useEffect(() => {
    if (shop === undefined) return;
    for (const [rewardId, wish] of lost.current) {
      const mine = broughtBy(wish, rewardId, shop);
      if (mine === undefined) continue;
      lost.current.delete(rewardId);
      onGranted(mine, shop);
    }
  });
  return lost.current;
}

/** A ticket as the list has it while it still waits at the desk. */
const waiting = ({ redemptions }: ShopView, id: string): MyRedemption | undefined =>
  redemptions.find((one) => one.id === id && one.status === "reserved");

/** That a ticket was given back: it waits no longer. */
const wentBack =
  ({ id }: MyRedemption): Shows =>
  (list) =>
    waiting(list, id) === undefined;

/** That the desk was told of a ticket: it has it ready until another time than before, or has handed it over since. */
const deskKnows =
  ({ id, collectUntil }: MyRedemption): Shows =>
  (list) => {
    const mine = waiting(list, id);
    return mine === undefined || ![null, collectUntil].includes(mine.collectUntil);
  };

/** What lies open over the lane: a prize, or a ticket. */
export type Step =
  | Readonly<{
      stage: "offer";
      /** As it was when the player opened it: another deal is told, never put in its place. */
      reward: ShopReward;
      /** The terms before a first reservation. */
      terms?: boolean;
      /** Its ticket has just gone back. */
      back?: boolean;
      /** An address has named it: behind its sheet the lane goes to where it stands. */
      named?: boolean;
    }>
  | Readonly<{
      stage: "ticket";
      id: string;
      /** It comes out of the slot in the place of its prize: one just made, or one the player asks to see again. */
      out?: "made" | "shown";
    }>;

/** What a player does in the shop on the screen: one call at a time, and it shows at once what each has changed. */
export function useShopActions(
  eventId: string,
  shop: ShopView | undefined,
  confirm: Shop["confirm"],
) {
  const { t, language } = useI18n();
  const { currency } = useTerms();
  const [step, setStep] = useState<Step>();
  /** A reservation has just gone back, and its prize is not there to say so. */
  const [returned, setReturned] = useState(false);
  const { run, sending, pending, problem, setWhy, failed, forget } = useRequest(shop);
  const saveFor = useGoalWish(eventId, confirm);

  /** The prize is the player's now, and nobody saves for what they have (ADR-893). If this fails, it is not said. */
  const endGoal = (rewardId: string | undefined, { goalRewardId }: ShopView) => {
    if (goalRewardId === rewardId) void saveFor(null);
  };
  const lost = useLostWishes(shop, (mine, now) => {
    if (counts(mine) > 0) endGoal(mine.rewardId, now);
    if (step?.stage === "offer" && step.reward.id === mine.rewardId && isLive(mine))
      setStep({ stage: "ticket", id: mine.id, out: "made" });
  });

  const open = useCallback(
    (next: Step) => {
      if (sending.current) return;
      setWhy(null);
      setReturned(false);
      setStep(next);
    },
    [sending, setWhy],
  );

  /**
   * Says why a call did nothing, and reads the shop: after a refusal the one on the screen is no longer the real one, and
   * what nobody could say may have been done.
   */
  const undone = (result: NotDone, shows: Shows, sentBefore = false) => {
    failed(result, shows, sentBefore);
    if (result.kind !== "signed_out") void confirm();
  };

  const reserve = (reward: ShopReward, view: ShopView, now: number) =>
    run("reserve", async () => {
      if (!currentOffer(view, reward, now)) {
        setWhy({ words: MESSAGES["market.changed"] });
        return;
      }
      const { id } = reward;
      const asked = lost.get(id);
      const wish = wishFor(asked, reward, view);
      const shows: Shows = (list) => broughtBy(wish, id, list) !== undefined;
      const result = await reserveReward(api.session, reward, wish.key);
      if (result.kind !== "done") {
        // One that was sent again is still kept, or the list has shown its ticket meanwhile.
        if (result.kind === "network" && wish !== asked) lost.set(id, wish);
        undone(result, shows, wish === asked);
      } else if (wish !== asked) {
        settleBalance(eventId, result.balance);
        void confirm((held) => withPurchase(held, reward, result));
        setReturned(false);
        setStep({ stage: "ticket", id: result.redemption.id, out: "made" });
        endGoal(id, view);
      } else if (!(await confirm())) setWhy({ words: MESSAGES["signIn.offline"], shows });
    });

  const cancel = (mine: MyRedemption, view: ShopView) => {
    const { id, rewardId } = mine;
    const closed = view.shop.state === "closed";
    const confirmed = () =>
      run("cancel", async () => {
        const result = await cancelRedemption(api.session, id);
        if (result.kind !== "done") return undone(result, wentBack(mine));
        settleBalance(eventId, result.balance);
        void confirm((held) => withReturned(held, result));
        const reward = closed ? undefined : view.rewards.find((one) => one.id === rewardId);
        setStep(reward && { stage: "offer", reward, back: true });
        setReturned(reward === undefined);
      });
    const words = { currency: termFor(currency, language) };
    const body = t("shop.cancelBody", words);
    showAlert(
      t("shop.cancelTitle"),
      closed ? `${body} ${t("shop.cancelClosedNote", words)}` : body,
      [
        { text: t("souk.keep"), style: "cancel" },
        { text: t("shop.cancel"), style: "destructive", onPress: () => void confirmed() },
      ],
    );
  };

  /** The ticket stays open: the sheet falls while My QR is in front, and the way back leads to it. */
  const collect = (mine: MyRedemption) =>
    run("collect", async () => {
      const result = await startCollect(api.session, mine.id);
      if (result.kind !== "done") return undone(result, deskKnows(mine));
      router.push("/my-qr");
    });

  const pin = (rewardId: string | null) =>
    run("pin", async () => {
      const result = await saveFor(rewardId);
      if (result.kind !== "done") undone(result, (list) => list.goalRewardId === rewardId);
    });

  const close = useCallback(() => {
    if (sending.current) return;
    setStep(undefined);
    forget();
  }, [sending, forget]);
  return { step, open, close, pending, problem, returned, reserve, cancel, collect, pin };
}

export type ShopActions = ReturnType<typeof useShopActions>;
