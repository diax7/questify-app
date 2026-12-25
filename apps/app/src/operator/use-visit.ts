import { useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { usePull, type Pull } from "#src/api/use-fresh.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { decided } from "#src/operator/answers.ts";
import {
  OFFER_POLL_MS,
  itemAction,
  offerOutcome,
  type DeskInfo,
  type DeskItem,
  type Found,
  type OfferPoll,
} from "#src/operator/desk.ts";
import {
  isOpen,
  pendingCount,
  readAgain,
  receiptOf,
  type Done,
  type Dones,
} from "#src/operator/item-row.ts";
import {
  cancelAtDesk,
  findAtDesk,
  handOverAtDesk,
  lookUpAtDesk,
  pollOffer,
} from "#src/operator/operator-api.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import type { Result } from "#src/operator/ResultCover.tsx";
import { useTell, useTrouble, type Say, type Trouble } from "#src/operator/use-answer.tsx";
import { useEvery, useHere } from "#src/operator/use-every.ts";

/** How the desk found this player: the code on their phone, or the name or number someone typed. */
export type Source = Readonly<{ kind: "code" | "typed"; value: string }>;

/** One player at the desk. */
export type Visit = Readonly<{ found: Found; source: Source }>;

export const lookUp = (eventId: string, { kind, value }: Source) =>
  (kind === "code" ? lookUpAtDesk : findAtDesk)(api.session, eventId, value);

/** How often the desk looks whether the player has tapped Collect by now. */
const READY_POLL_MS = 3_000;

/** What is on the desk now, and which prizes the desk is `unsure` of: a tap was sent and has no answer (yet). */
type State = Readonly<{ found: Found; done: Dones; unsure: readonly string[] }>;

const without = (done: Dones, id: string): Dones => {
  const { [id]: _gone, ...rest } = done;
  return rest;
};

const except = (ids: readonly string[], id: string): readonly string[] =>
  ids.filter((one) => one !== id);

const withOffer = (found: Found, id: string, offerUntil: string | null): Found => ({
  ...found,
  items: found.items.map((item) =>
    item.id === id ? { ...item, offered: true, offerUntil } : item,
  ),
});

type Desk = Readonly<{
  visit: Visit;
  desk: DeskInfo;
  say: Say;
  /** On to the next player, with what the camera shows until then. */
  leave: (last?: Result) => void;
}>;

/** Asks again and again what became of these prizes. Without an answer it asks once more in two seconds. */
function useAsking(
  prizes: readonly DeskItem[],
  tell: (item: DeskItem, poll: OfferPoll) => void,
): void {
  const trouble = useTrouble();
  const here = useHere();
  useEvery(prizes.length === 0 ? null : OFFER_POLL_MS, async () => {
    for (const item of prizes) {
      const poll = await pollOffer(api.session, item.id);
      if (!here.current) return;
      if (poll.kind === "removed" || poll.kind === "signed_out") trouble(poll);
      if (poll.kind === "poll") tell(item, poll);
    }
  });
}

/** What is on the desk now. Two answers may come at the same moment, so each starts from what the other left. */
function useDeskState(first: Found) {
  const [state, setState] = useState<State>({ found: first, done: {}, unsure: [] });
  const latest = useRef(state);
  const change = (next: (now: State) => Partial<State>) => {
    latest.current = { ...latest.current, ...next(latest.current) };
    setState(latest.current);
  };
  return { state, latest, change };
}

/**
 * Handed over, Hand over and Cancel for the player at the desk (FR-925, FR-509, FR-513). While the player has something
 * to do in their own app (Collect, or Accept), the desk asks by itself, so nobody has to refresh. It also asks after a tap
 * that got no answer, until it knows whether the prize was handed over or cancelled by it.
 */
export function useVisit({ visit, desk, say, leave }: Desk) {
  const { t, language } = useI18n();
  const { eventId, keys } = useOperator();
  const fail = useTell(say);
  const unread = useTell(say, "state.failed");
  const here = useHere();
  const [busy, setBusy] = useState<string | null>(null);
  const { state, latest, change } = useDeskState(visit.found);
  const { found, done, unsure } = state;

  const mark = (id: string, what: Done) => change((now) => ({ done: { ...now.done, [id]: what } }));

  /** The offer is on the player's phone and waits for their Accept. */
  const offered = (id: string, offerUntil: string | null) =>
    change((now) => ({
      found: withOffer(now.found, id, offerUntil),
      done: without(now.done, id),
      unsure: except(now.unsure, id),
    }));

  /** The whole screen says so, once. When it was the last one, the next player can be scanned right under it. */
  const handedOver = (id: string) => {
    mark(id, "handed_over");
    const now = latest.current;
    const item = now.found.items.find((one) => one.id === id);
    if (item === undefined) return;
    const result: Result = {
      look: "green",
      word: t(receiptOf(item, "handed_over") ?? "operator.desk.done"),
      player: now.found.player,
      lines: [textIn(item.name, language)],
    };
    if (pendingCount(now.found.items, now.done) === 0) leave(result);
    else say(result);
  };

  const read = async () => {
    const answer = await lookUp(eventId, visit.source);
    if (!here.current) return answer;
    if (answer.kind === "lookup" && answer.lookup.kind === "found") {
      const next = answer.lookup;
      change((now) => ({ found: readAgain(now.found, next, now) }));
    }
    return answer;
  };

  /** Sends one thing about one row, under one key until it is answered. */
  const ask = async <Answer extends Trouble>(
    what: string,
    { id }: DeskItem,
    send: (id: string, key: string) => Promise<Answer>,
  ): Promise<Answer | null> => {
    setBusy(id);
    change((now) => ({ unsure: [...except(now.unsure, id), id] }));
    const answer = await send(id, keys.of(`${what}:${id}`));
    keys.answered(`${what}:${id}`, answer);
    if (!here.current) return null;
    // By now another prize may be on its way.
    setBusy((now) => (now === id ? null : now));
    // The desk asked, and knows by now how it ended: a tap that fails after that takes nothing back.
    if (!isOpen(latest.current.done[id])) return null;
    if (decided(answer)) change((now) => ({ unsure: except(now.unsure, id) }));
    return answer;
  };

  /** A no often means that something changed since the scan. */
  const refuse = (answer: Trouble) => {
    fail(answer);
    if (answer.kind === "refused") void read();
  };

  const handOver = async (item: DeskItem) => {
    const answer = await ask("hand", item, (id, key) => handOverAtDesk(api.session, id, key));
    if (answer === null) return;
    if (answer.kind === "handed_over") return handedOver(item.id);
    if (answer.kind === "offered") return offered(item.id, answer.offerUntil);
    refuse(answer);
  };

  const cancel = async (item: DeskItem) => {
    const answer = await ask("cancel", item, (id, key) => cancelAtDesk(api.session, id, key));
    if (answer === null) return;
    if (answer.kind === "cancelled") mark(item.id, "cancelled");
    else refuse(answer);
  };

  /** What the server says about a prize that is still open here; what comes too late says nothing new. */
  const settle = ({ id, offered: shown }: DeskItem, poll: OfferPoll) => {
    if (!isOpen(latest.current.done[id])) return;
    const outcome = offerOutcome(poll, Date.now());
    if (outcome === "accepted") return handedOver(id);
    if (outcome === "ended") return mark(id, poll.status === "cancelled" ? "cancelled" : "ended");
    if (outcome === "waiting") return offered(id, poll.offerUntil);
    if (shown) mark(id, "lapsed");
  };

  const open = found.items.filter((item) => isOpen(done[item.id]));
  const asked = open.filter(
    (item) => unsure.includes(item.id) || (item.offered && done[item.id] !== "lapsed"),
  );
  useAsking(asked, settle);
  const collecting =
    visit.source.kind === "code" &&
    open.some((item) => itemAction(item, desk, found, Date.now()) === "not_ready");
  useEvery(collecting ? READY_POLL_MS : null, read);

  const pull: Pull = usePull(async () => {
    const answer = await read();
    if (answer.kind !== "lookup") return unread(answer);
    if (answer.lookup.kind === "refused") say({ look: "red", word: t(answer.lookup.reason) });
  });
  /** What is on its way, unless the desk has learned in another way how it ended. */
  const sending = busy !== null && isOpen(done[busy]) ? busy : null;
  return { found, done, busy: sending, pull, handOver, cancel };
}
