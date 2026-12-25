import { MESSAGES, type LocalizedText } from "@questify/shared";
import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { oneAtATime } from "#src/api/one-at-a-time.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { fetchDeskItems, fetchShop, type ShopAnswer, type ShopView } from "#src/event/shop-api.ts";
import { OFFER_POLL_MS } from "#src/operator/desk.ts";
import { useEvery, useHere } from "#src/operator/use-every.ts";
import { isOpen, withEnd, withHeld, type DeskTicket, type Held } from "#src/souk/desk-tickets.ts";
import { noteTorn } from "#src/souk/ticket-memory.ts";
import { cameOf, noteTold, sayNo, sayYes, untoldYeses, type Came } from "#src/souk/yeses.ts";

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

/** What became of a ticket the desk no longer lists. */
async function endOf(
  ticket: Held,
  shopOf: (eventId: string) => Promise<ShopAnswer>,
): Promise<Came> {
  const came = await cameOf(api.session, ticket);
  const { id, eventId } = ticket.item;
  // What the desk sold was withdrawn or ran out; what is the player's already may have been handed over.
  if (came.kind !== "gone" || ticket.from === "sale" || eventId === null) return came;
  const taken = takenAt(await shopOf(eventId), id);
  if (taken === undefined) return { kind: "network" };
  return taken ? { kind: "taken" } : came;
}

/** An end without its words, such as "Ask the desk to try again" when the desk just did. */
const unsaid = (came: Came): Came => (came.kind === "gone" ? { kind: "gone" } : came);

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
      show(withEnd(newest.current, id, taken));
      noteTold(id);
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

/** Accept or Pay, and Not now: one call at a time. */
function useAnswers(
  here: Readonly<{ current: boolean }>,
  { newest, end }: Pick<ReturnType<typeof useTickets>, "newest" | "end">,
) {
  const [pressed, setPressed] = useState<Pressed | null>(null);
  const [told, setTold] = useState<Told | null>(null);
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
    setTold({ id, words, lost: came.kind === "network" });
    // What is said to Not now says nothing about a payment nobody heard of.
    if (takes && came.kind === "refused") noteTold(id);
  };
  const answer = async (held: Held, takes: boolean) => {
    if (sending.current) return;
    sending.current = true;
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
      setTold((now) => {
        if (now !== null && now.id !== id) return now;
        if (came.kind === "gone" && came.problem) return { id, words: came.problem, lost: false };
        return came.kind === "taken" || now?.lost ? null : now;
      });
    },
    [end],
  );
  /** Something new lies there: what was said of an offer that is over is not said over it. */
  const outdate = useCallback(
    () => setTold((now) => (now !== null && isOpen(newest.current, now.id) ? now : null)),
    [newest],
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
        const before = newest.current;
        const fresh = held.some(({ item: { id } }) => before.every(({ item }) => item.id !== id));
        show(withHeld(before, held));
        if (fresh) outdate();
        meet(held);
        const left = newest.current.filter(({ state }) => state === "left");
        await Promise.all(
          left.map(async (ticket) => {
            const came = await endOf(ticket, readShop);
            if (here.current) settle(ticket, fresh ? unsaid(came) : came);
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
