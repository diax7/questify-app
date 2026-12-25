import type { EventRecap } from "@questify/shared";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { fetchActivity } from "#src/event/activity-api.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { questsOf } from "#src/event/quest-list.ts";
import { fetchQuests } from "#src/event/quests-api.ts";
import { fetchRecap, type RecapAnswer } from "#src/event/recap-api.ts";
import { fetchShop } from "#src/event/shop-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Breathe } from "#src/motion/Breathe.tsx";
import { Loading } from "#src/motion/Skeleton.tsx";
import { useRead, type Read } from "#src/questify/use-read.ts";
import { lastQuest } from "#src/story/last-quest.ts";
import { Story } from "#src/story/Story.tsx";
import { wonWithPlace } from "#src/story/won.ts";

type Answer = Exclude<RecapAnswer, Readonly<{ kind: "network" | "signed_out" }>>;

async function readRecap(eventId: string): Promise<Answer | null> {
  const answer = await fetchRecap(api.session, eventId);
  return answer.kind === "network" || answer.kind === "signed_out" ? null : answer;
}

/** What the place has won. The story does not wait for it, and goes on without it. */
async function readWon(eventId: string) {
  const answer = await fetchShop(api.session, eventId);
  return answer.kind === "shop" ? { won: wonWithPlace(answer.view.redemptions) } : null;
}

/** The event's quests, as the app has them already, or else as the server gives them. */
async function readCategories(eventId: string) {
  const held = questsOf(eventId);
  if (held !== undefined && held !== null) return held.categories;
  const answer = await fetchQuests(api.session, eventId);
  return answer.kind === "quests" ? answer.view.categories : [];
}

/** The quest the evening ended with, for its seal. The story does not wait for it either. */
async function readLast(eventId: string) {
  const [answer, categories] = await Promise.all([
    fetchActivity(api.session, eventId, null),
    readCategories(eventId),
  ]);
  return answer.kind === "page" ? { last: lastQuest(answer.page.entries, categories) } : null;
}

/** The story as it was when it was opened: an answer that comes later does not change it under a person's hand. */
function useFirst(answer: Answer | null): EventRecap | null {
  const [recap, setRecap] = useState<EventRecap | null>(null);
  useEffect(() => {
    if (answer?.kind === "recap") setRecap((told) => told ?? answer.recap);
  }, [answer]);
  return recap;
}

/** Why there is no story, or that it is on its way. */
function Instead({
  read: { data, failed, retry, retrying },
  onLeave,
}: Readonly<{ read: Read<Answer>; onLeave: () => void }>) {
  const { t } = useI18n();
  const back = { label: t("common.back"), onPress: onLeave };
  if (data?.kind === "not_ended")
    return <StateView pose="wait" title={t("recap.notEnded")} action={back} />;
  if (data?.kind === "gone")
    return <StateView pose="leave" title={t("recap.gone")} action={back} />;
  if (failed) return <Failed onRetry={retry} busy={retrying} />;
  return (
    <Loading>
      <View style={s.wait}>
        <Breathe>
          <Art name="lantern-lit" size={72} />
        </Breathe>
      </View>
    </Loading>
  );
}

/** A player's own story of an event that is over (FR-752). */
export default function RecapScreen() {
  const { eventId } = useEvent();
  const read = useRead(() => readRecap(eventId), [eventId]);
  const won = useRead(() => readWon(eventId), [eventId]).data?.won ?? null;
  const last = useRead(() => readLast(eventId), [eventId]).data?.last ?? null;
  const recap = useFirst(read.data);
  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: "/event/[eventId]", params: { eventId } });
  }, [eventId]);
  return (
    <Story
      recap={recap}
      won={won}
      last={last}
      instead={<Instead read={read} onLeave={leave} />}
      onLeave={leave}
    />
  );
}

const s = StyleSheet.create({ wait: { alignItems: "center" } });
