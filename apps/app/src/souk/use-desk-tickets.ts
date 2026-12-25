import { MESSAGES, type LocalizedText } from "@questify/shared";
import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { oneAtATime } from "#src/api/one-at-a-time.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { fetchDeskItems, fetchShop, type ShopAnswer, type ShopView } from "#src/event/shop-api.ts";
import { OFFER_POLL_MS } from "#src/operator/desk.ts";
import { useEvery, useHere } from "#src/operator/use-every.ts";
import {
  aheadAfter,
  cameSince,
  handedIn,
  isOpen,
  layOf,
  withEnd,
  withHeld,
  type DeskTicket,
  type Held,
  type Lay,
} from "#src/souk/desk-tickets.ts";
import { noteTorn } from "#src/souk/ticket-memory.ts";
import {
  cameOf,
  noteTold,
  paidFor,
  sayNo,
  sayYes,
  untoldYeses,
  type Came,
} from "#src/souk/yeses.ts";

/** Without anything at the desk My QR stops asking after this long; "Check again" starts it once more. */
const WATCH_LIMIT_MS = 3 * 60_000;

/** The shops of the events the tickets belong to: null when one could not be read. */
type Shops = Readonly<Record<string, ShopView | null>>;

function useShops() {
  const [shops, setShops] = useState<Shops>({});
  const asked = useRef(new Set<string>());
  /** Reads an event's shop, which knows a prize's picture and what became of it. */
  const read = useCallback(async (eventId: string): Promise<ShopAnswer> => {
    asked.current.add(eventId);
    const answer = await fetchShop(api.session, eventId);
    const shop = answer.kind === "shop" ? answer.view : null;
    setShops((known) => ({ ...known, [eventId]: shop ?? known[eventId] ?? null }));
    return answer;
  }, []);
  /** Reads each shop once, for the pictures. */
  const meet = useCallback(
    (held: readonly Held[]) => {
      for (const { item } of held)
        if (item.eventId !== null && !asked.current.has(item.eventId)) void read(item.eventId);
    },
    [read],
  );
  return { shops, read, meet };
}

/** Whether a ticket was taken, by its event's shop; undefined while nobody can say. */
function takenAt(shop: ShopAnswer, ticketId: string): boolean | undefined {
  if (shop.kind === "shop")
    return shop.view.redemptions.some(
      ({ id, status }) => id === ticketId && status === "handed_over",
    );
  // A shop that is switched off never tells, though its prizes are still handed over (ADR-384): the ticket goes, untorn.
  return shop.kind === "gone" || (shop.kind === "network" && shop.refused) ? false : undefined;
}

/**
 * What became of a ticket the desk no longer lists. `handed` is what the desk's own list says of it. Without its yes a
 * yes of the player that nobody heard of is still asked about, for the server's words.
 */
async function endOf(
  ticket: Held,
  handed: boolean | undefined,
  shopOf: (eventId: string) => Promise<ShopAnswer>,
): Promise<Came> {
  if (handed === true) {
    paidFor(api.session, ticket);
    return { kind: "taken" };
  }
  const came = await cameOf(api.session, ticket);
  if (handed === false) return came;
  // An older server only lists what is there, so its event's shop is asked.
  const { id, eventId } = ticket.item;
  // What the desk sold was withdrawn or ran out; what is the player's already may have been handed over.
  if (came.kind !== "gone" || ticket.from === "sale" || eventId === null) return came;
  const taken = takenAt(await shopOf(eventId), id);
  if (taken === undefined) return { kind: "network" };
  return taken ? { kind: "taken" } : came;
}

/** What the player said yes to on an earlier visit, which went before it could tell them what became of it. */
const stillOpen = (): readonly DeskTicket[] =>
  untoldYeses().map((held): DeskTicket => ({ ...held, state: "left" }));

/** The tickets on the page. `newest` is right between two drawings as well, where one answer follows another. */
function useTickets() {
  const [tickets, setTickets] = useState(stillOpen);
  const newest = useRef(tickets);
  const show = useCallback((next: readonly DeskTicket[]) => {
    newest.current = next;
    setTickets(next);
  }, []);
  const end = useCallback(
    ({ from, item: { id, eventId } }: Held, taken: boolean) => {
      noteTold(id);
      // Known already, by another answer: a torn ticket stays torn, whatever is said to a later Not now.
      if (!isOpen(newest.current, id)) return;
      show(withEnd(newest.current, id, taken));
      // It is torn here, so it is not torn again among the rewards.
      if (taken && from === "pass" && eventId !== null) void noteTorn(keyValueStore, eventId, id);
    },
    [show],
  );
  return { tickets, newest, show, end };
}

/** What the player pressed last, until the server has answered it. */
type Pressed = Readonly<{ id: string; takes: boolean }>;
/** Why it did nothing, or that nobody can say it (`lost`). */
type Told = Readonly<{ id: string; words: LocalizedText; lost: boolean }>;

/** What the server said to a yes whose answer was lost, once that is known; null when it said nothing. */
const lateWords = (id: string, came: Came): Told | null =>
  came.kind === "gone" && came.problem ? { id, words: came.problem, lost: false } : null;

/** Accept or Pay, and Not now: one call at a time. */
function useAnswers(
  here: Readonly<{ current: boolean }>,
  { newest, end }: Pick<ReturnType<typeof useTickets>, "newest" | "end">,
) {
  const [pressed, setPressed] = useState<Pressed | null>(null);
  const [told, setTold] = useState<Told | null>(null);
  /** What lay there when the player last pressed, or was told why it did nothing. */
  const lay = useRef<Lay>(new Map());
  /**
   * Whether words still stand. What lay there already leaves them there to be read; what the desk has brought since takes
   * them away, or "Ask the desk to try again" would stand over what it just did. Only the loss of an answer stands beside
   * another thing, for as long as nobody knows what became of it.
   */
  const stands = useCallback(
    ({ id, lost }: Told) =>
      cameSince(lay.current, newest.current).every(
        ({ item }) => lost && item.id !== id && isOpen(newest.current, id),
      ),
    [newest],
  );
  /** No press goes without a word, whatever the desk has brought by now, unless that is the same prize once more. */
  const reply = (next: Told) => {
    const anew = cameSince(lay.current, newest.current).some(({ item }) => item.id === next.id);
    if (!next.lost) lay.current = layOf(newest.current);
    setTold(anew ? null : next);
  };
  /** Raised by every answer of the server: what was read before it says how things were before it. */
  const turn = useRef(0);
  const sending = useRef(false);
  const tell = (held: Held, takes: boolean, came: Came) => {
    const { id } = held.item;
    if (came.kind === "signed_out") return router.replace("/home");
    if (came.kind === "taken" || came.kind === "gone") return end(held, came.kind === "taken");
    // A look at the desk may have ended it by now; then nothing is left to say about it.
    if (!isOpen(newest.current, id)) return;
    const words = came.problem ?? MESSAGES["join.network"];
    reply({ id, words, lost: came.kind === "network" });
    // What is said to Not now says nothing about a payment nobody heard of.
    if (takes && came.kind === "refused") noteTold(id);
  };
  const answer = async (held: Held, takes: boolean) => {
    if (sending.current) return;
    sending.current = true;
    lay.current = layOf(newest.current);
    setPressed({ id: held.item.id, takes });
    setTold(null);
    const came = await (takes ? sayYes : sayNo)(api.session, held);
    // A page that has gone tells nobody anything: the next one asks again.
    if (!here.current) return;
    turn.current += 1;
    sending.current = false;
    setPressed(null);
    tell(held, takes, came);
  };
  /**
   * What became of a ticket that has left the desk. By then a lost answer is known: its words are told in the place of the
   * loss, also to a player who only comes back for them.
   */
  const settle = useCallback(
    (held: Held, came: Came) => {
      if (came.kind !== "taken" && came.kind !== "gone") return;
      const { id } = held.item;
      end(held, came.kind === "taken");
      const late = lateWords(id, came);
      setTold((now) => {
        if (now !== null && now.id !== id) return now;
        if (late !== null) return stands(late) ? late : null;
        return came.kind === "taken" || now?.lost ? null : now;
      });
    },
    [end, stands],
  );
  /** After every look at the desk. Words that go are gone for good, also when what took them away goes as well. */
  const outdate = useCallback(
    () => setTold((now) => (now !== null && stands(now) ? now : null)),
    [stands],
  );
  return { pressed, told, turn, answer, settle, outdate };
}

/**
 * How often the desk is asked: at its own rhythm while something is there, so the player sees the moment their prize changes
 * hands (PE-36), and for a few minutes while a desk may still hold something out; only while somebody looks at the page.
 */
function useRhythm(
  read: () => Promise<unknown>,
  { open, watch }: Readonly<{ open: boolean; watch: boolean }>,
) {
  const focused = useIsFocused();
  const [tired, setTired] = useState(false);
  const may = watch && !open;
  const waits = may && !tired;
  useEvery(focused && (open || waits) ? OFFER_POLL_MS : null, read);
  useEffect(() => {
    if (!waits) return undefined;
    const timer = setTimeout(() => setTired(true), WATCH_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [waits]);
  const look = useCallback(() => {
    setTired(false);
    return read();
  }, [read]);
  return { again: useFresh(look), stopped: may && tired };
}

/**
 * What the prize desk has for the player who shows their code (T-206, T-612): prizes it has ready or holds out, and what it
 * sells.
 */
export function useDeskTickets() {
  const here = useHere();
  const { shops, read: readShop, meet } = useShops();
  const { tickets, newest, show, end } = useTickets();
  const [watch, setWatch] = useState(false);
  const [aheadMs, setAhead] = useState<number | null>(null);
  const { pressed, told, turn, answer, settle, outdate } = useAnswers(here, { newest, end });
  const read = useMemo(
    () =>
      oneAtATime(async () => {
        const asked = turn.current;
        const next = await fetchDeskItems(api.session);
        if (next.kind === "signed_out") router.replace("/home");
        if (next.kind !== "items" || asked !== turn.current) return;
        const held = [
          ...next.sales.map((item): Held => ({ from: "sale", item })),
          ...next.items.map((item): Held => ({ from: "pass", item })),
        ];
        setWatch(next.watch);
        setAhead((known) => aheadAfter(known, next.clock));
        show(withHeld(newest.current, held));
        outdate();
        meet(held);
        const left = newest.current.filter(({ state }) => state === "left");
        await Promise.all(
          left.map(async (ticket) => {
            const came = await endOf(ticket, handedIn(next.handedOver, ticket), readShop);
            if (here.current) settle(ticket, came);
          }),
        );
      }),
    [turn, show, newest, meet, readShop, here, settle, outdate],
  );
  const open = tickets.some(({ state }) => state !== "taken");
  const { again, stopped } = useRhythm(read, { open, watch });
  return {
    tickets,
    shops,
    /** How far the server's clock is ahead of the phone's: every offer runs out by the server's. */
    aheadMs: aheadMs ?? 0,
    pressed,
    answer,
    again,
    /** It has stopped asking, and the desk may still hold something out. */
    stopped,
    /** Why the player's last answer did nothing. */
    problem: told?.words ?? null,
  };
}

export type DeskTickets = ReturnType<typeof useDeskTickets>;
