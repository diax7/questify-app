import type { City, QuestifyRankingScope } from "@questify/shared";
import { useEffect, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { boardOf, type BoardPart } from "#src/explore/board.ts";
import { appendEvents, fetchPublicPage, type ListedEvent } from "#src/explore/public-events.ts";
import { fetchQuestifyRanking, type QuestifyRankingAnswer } from "#src/explore/ranking-api.ts";
import { useAppWide } from "#src/home/use-app-wide.ts";
import { fetchCities, fetchForYou, fetchPreferences } from "#src/marketing/marketing-api.ts";
import { createSingleFlight } from "#src/questify/event-pages.ts";
import { partOf, together, type Together } from "#src/questify/together.ts";
import { useRead, type Read } from "#src/questify/use-read.ts";

type Page = Readonly<{ events: readonly ListedEvent[]; next: string | null }>;

const NOTHING: Page = { events: [], next: null };

async function readPage(cursor: string | null): Promise<Page | null> {
  const page = await fetchPublicPage(api.client, cursor);
  return page.kind === "page" ? page : null;
}

/** The next page of a list, while there is one; `failed`: it did not come, and `load` asks for the same one again. */
type More = Readonly<{ load: () => void; busy: boolean; failed: boolean }> | null;

/** The pages behind the first one. A first page that changed starts them again. */
function useLaterPages(first: Page): Readonly<{ events: readonly ListedEvent[]; more: More }> {
  const [later, setLater] = useState<Page | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [flight] = useState(createSingleFlight);
  const head = JSON.stringify([first.next, first.events.map(({ id }) => id)]);
  useEffect(() => {
    setLater(null);
    setFailed(false);
  }, [head]);
  const { events, next } = later ?? { ...NOTHING, next: first.next };
  const load = () =>
    void flight(async () => {
      setBusy(true);
      const page = await readPage(next);
      setBusy(false);
      setFailed(page === null);
      if (page !== null) setLater({ events: appendEvents(events, page.events), next: page.next });
    });
  return {
    events: appendEvents(first.events, events),
    more: next === null ? null : { load, busy, failed },
  };
}

type Taste = Readonly<{ city: City | null }>;

/** The city the player chose, if any. Without an answer the board has no part of its own for it, and nothing is missing. */
async function readTaste(): Promise<Taste | null> {
  const [chosen, cities] = await Promise.all([
    fetchPreferences(api.session),
    fetchCities(api.session),
  ]);
  if (chosen === null || cities === null) return null;
  return { city: cities.find(({ id }) => id === chosen.cityId) ?? null };
}

/** The Questify-wide ranking (FR-611), of all time or of this month. It says for itself when it could not be read. */
function useRanking(signedIn: boolean) {
  const [scope, setScope] = useState<QuestifyRankingScope>("lifetime");
  const read = useRead(async (): Promise<QuestifyRankingAnswer | null> => {
    if (!signedIn) return { kind: "signed_out" };
    const answer = await fetchQuestifyRanking(api.session, scope);
    return answer.kind === "failed" ? null : answer;
  }, [scope, signedIn]);
  return { scope, setScope, read };
}

export type Board = Together &
  Readonly<{
    /** Null while they are on their way. */
    parts: readonly BoardPart[] | null;
    city: City | null;
    more: More;
    ranking: ReturnType<typeof useRanking>;
  }>;

const answered = ({ data, failed }: Read<unknown>): boolean => data !== null || failed;

const NO_CITY: Taste = { city: null };

/** What hangs on the board of Explore: the public events, sorted by what suits a signed-in player. */
export function useBoard(signedIn: boolean): Board {
  const first = useRead(() => readPage(null), []);
  const { events, more } = useLaterPages(first.data ?? NOTHING);
  const suited = useRead(async () => (signedIn ? fetchForYou(api.session) : []), [signedIn]);
  const taste = useRead(async () => (signedIn ? readTaste() : NO_CITY), [signedIn]);
  const city = taste.data?.city ?? null;
  const ranking = useRanking(signedIn);
  const appWide = useAppWide();
  const lost = useSignal() === "lost";
  // The board stands without the city, the ranking and the profile: they are read again with it, and never missed.
  const parts = [partOf(first, null), partOf(suited, null), partOf(taste, NO_CITY)];
  const beside = [appWide.read, ranking.read].map((read) => ({ read, value: true }));
  // The order is settled before anything is drawn, so no event jumps to another place while a person looks for one.
  const ready = first.data !== null && answered(suited) && answered(taste);
  return {
    ...together([...parts, ...beside], lost),
    parts: ready ? boardOf({ listed: events, suited: suited.data ?? [], city }) : null,
    city,
    more,
    ranking,
  };
}
