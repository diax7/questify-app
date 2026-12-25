import { playerTabs, type Language } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { Button } from "#src/components/Controls.tsx";
import type { Award } from "#src/event/award.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { wayFrom, type Way } from "#src/event/moment.ts";
import { useBalance } from "#src/event/purse.ts";
import { WAY_WORDS } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";
import { leadsTo, type Taken } from "#src/seal/follow.ts";
import { toQuest, WAY_HEIGHT, WayOn, type WayLook } from "#src/seal/WayOn.tsx";

/** Where a person goes from a seal. Each screen that shows one leaves in its own way. */
export type WaysOut = Readonly<{
  /** The page of the next quest. */
  next: (questId: string) => void;
  /** Another place of the event, when nothing is open now: the rewards, the ranking, the history. */
  way: (way: Way) => void;
  /** The trail. Keep it steady with `useCallback`: Android's Back does the same. */
  back: () => void;
}>;

/** The best place for a player who has nothing to do now. The shop has one only while they have a purse. */
export function usePlaceToGo(eventId: string): Way {
  const { featureOn, layout } = useEvent();
  const tabs = playerTabs(featureOn, layout.bar);
  const purse = useBalance(eventId) !== null;
  return wayFrom("between", {
    agenda: false,
    rewards: purse && tabs.some(({ tab }) => tab === "rewards"),
    ranking: featureOn("ranking"),
    recap: false,
  });
}

type Main = Readonly<{
  way: WayLook;
  /** The only way from here: nothing stands under it. */
  alone?: true;
}>;

type Said = Readonly<{ t: Translate; language: Language; place: Way }>;

/** The moment after this one, by its name: the stage whose flag goes up, or the gate that opens after the last quest. */
function toMoment({ stage, last }: Award, { t, language }: Said): Main {
  if (last || stage === null) {
    const to = { art: IDEA_ART.open, title: t("town.allDone") };
    return { way: { label: t("common.continue"), to }, alone: true };
  }
  const to = { art: "flag-up", title: textIn(stage.name, language) } as const;
  return { way: { label: t("town.stageDone"), to } };
}

/** What the main button says: always where it leads. */
function mainOf(taken: Taken, followed: boolean, said: Said): Main {
  if (followed) return toMoment(taken.award, said);
  const ahead = leadsTo(taken);
  const { t, language, place } = said;
  switch (ahead.kind) {
    case "quest":
      return { way: toQuest(t("eventHome.upNext"), ahead.quest, language) };
    case "nothing":
      return { way: { label: t(WAY_WORDS[place]) } };
    case "unknown":
      return { way: { label: t("moment.backToTrail") }, alone: true };
  }
}

/**
 * The two ways on under a seal. Both stand there from its first frame, name where they lead and stay as they are, unless
 * the list says later that the event is not over after all. While a scan is being checked there is only the way back to the trail, with the place of the other kept free.
 */
export function SealFoot({
  taken,
  last = false,
  place,
  onMain,
  onBack,
}: Readonly<{
  taken: Taken | null;
  /** This is the second of two moments, so it leads on; the first one leads to it. */
  last?: boolean;
  place: Way;
  onMain: () => void;
  onBack: () => void;
}>) {
  const { t, language } = useI18n();
  const followed = !last && taken?.continues === true;
  const main = taken === null ? null : mainOf(taken, followed, { t, language, place });
  return (
    <>
      <View style={s.main}>{main === null ? null : <WayOn {...main.way} onPress={onMain} />}</View>
      {main?.alone ? null : <Button kind="text" label={t("moment.backToTrail")} onPress={onBack} />}
    </>
  );
}

const s = StyleSheet.create({ main: { minHeight: WAY_HEIGHT + 3 } });
