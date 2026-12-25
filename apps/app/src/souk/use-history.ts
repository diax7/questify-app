import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { oneAtATime } from "#src/api/one-at-a-time.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { fetchActivity, type ActivityPage } from "#src/event/activity-api.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { forget } from "#src/event/launch.ts";
import { spendableIn } from "#src/event/market.ts";
import { asksBalance } from "#src/event/purse.ts";
import { questsOf } from "#src/event/quest-list.ts";
import { fetchQuests } from "#src/event/quests-api.ts";
import { fetchShop } from "#src/event/shop-api.ts";
import { withFirst, withNext } from "#src/souk/history.ts";

/** A page of the record. An event that is no longer the player's leads to Questify's home, and gives nothing. */
async function readPage(eventId: string, cursor: string | null) {
  const answer = await fetchActivity(api.session, eventId, cursor);
  if (answer.kind !== "gone" && answer.kind !== "signed_out") return answer;
  if (answer.kind === "gone") await forget(keyValueStore, eventId);
  router.replace("/home");
  return null;
}

/** The purse over the record holds what its lines add up to, also when the page is the first one that is opened. */
async function readPurse(eventId: string): Promise<void> {
  const note = asksBalance();
  const answer = await fetchShop(api.session, eventId);
  if (answer.kind === "shop") note(eventId, spendableIn(answer.view));
}

type State = Readonly<{
  record: ActivityPage | null;
  /** Why the last look brought no page: no answer, or the player still waits to be let in. */
  without: "network" | "pending" | null;
}>;

/**
 * The player's points record in an event (FR-410): read again whenever they look at it, and further back page by page.
 */
export function useHistory(eventId: string) {
  const [{ record, without }, setState] = useState<State>({ record: null, without: null });
  const [further, setFurther] = useState<"rest" | "reads" | "failed">("rest");
  const shop = useEvent().featureOn("shop");
  const read = useCallback(async () => {
    if (shop) void readPurse(eventId);
    // The pictures of the quests are those of the list, which Home and the trail have read long before.
    if (questsOf(eventId) === null) void fetchQuests(api.session, eventId);
    const answer = await readPage(eventId, null);
    if (answer === null) return;
    setState((held) =>
      answer.kind === "page"
        ? { record: withFirst(held.record, answer.page), without: null }
        : { ...held, without: answer.kind },
    );
  }, [eventId, shop]);
  const again = useFresh(read);

  const cursor = record?.nextCursor ?? null;
  const more = useMemo(
    () =>
      cursor === null
        ? null
        : oneAtATime(async () => {
            setFurther("reads");
            const answer = await readPage(eventId, cursor);
            setFurther(answer?.kind === "page" ? "rest" : "failed");
            if (answer?.kind !== "page") return;
            setState((held) =>
              held.record === null
                ? held
                : { ...held, record: withNext(held.record, cursor, answer.page) },
            );
          }),
    [eventId, cursor],
  );
  return { record, without, again, more, further };
}
