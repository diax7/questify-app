import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART, pictureKind, questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import { Tag } from "#src/components/Tag.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { useLive } from "#src/event/LiveContext.tsx";
import { boostOf, chipsOf, pinOf, whyNot, type Speech } from "#src/event/quest-page.ts";
import { QuestEntry } from "#src/event/QuestEntry.tsx";
import { QuestFacts } from "#src/event/QuestFacts.tsx";
import { QuestRating } from "#src/event/QuestRating.tsx";
import { QuestValue } from "#src/event/QuestValue.tsx";
import { isSpent } from "#src/event/quest-state.ts";
import type { Quest } from "#src/event/quests-api.ts";
import { useClock } from "#src/event/use-clock.ts";
import { useVenueMaps } from "#src/event/use-venue-maps.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { Fold } from "#src/motion/Fold.tsx";
import { platform } from "#src/platform/current.ts";
import { ReportButton } from "#src/questify/ReportButton.tsx";
import { SealFace } from "#src/seal/SealFace.tsx";

const nothing = () => undefined;

/** The place of its kind; the seal of its kind, which a person keeps, once it was won, and a pale one in review. */
function Picture({ quest }: Readonly<{ quest: Quest }>) {
  const { width, height } = useWindowDimensions();
  const low = height < 700;
  const { scene, seal } = questArt(pictureKind(quest));
  const small = low ? 104 : 128;
  if (quest.waiting > 0) {
    return (
      <SealFace
        type={pictureKind(quest)}
        size={small}
        mode="waiting"
        checked={false}
        landed
        onLand={nothing}
      />
    );
  }
  return quest.state === "done" && !isSpent(quest) ? (
    <Art name={seal} size={small} />
  ) : (
    <Art name={scene} size={Math.min(width - 72, low ? 176 : 264)} aspect={1.3} />
  );
}

/** Where it is and how long it takes. The place opens the map when the event's map shows this quest. */
function Whereabouts({ quest }: Readonly<{ quest: Quest }>) {
  const { t, language, rtl } = useI18n();
  const { eventId, featureOn } = useEvent();
  const maps = useVenueMaps(eventId, quest.placeName !== null && featureOn("maps"));
  const pin = pinOf(maps, quest.id);
  if (quest.placeName === null || pin === null) return <QuestFacts quest={quest} />;
  const place = t("agenda.showPlace", { place: textIn(quest.placeName, language) });
  const minutes =
    quest.minutes === null
      ? null
      : t("town.minutesSaid", { minutes: formatNumber(quest.minutes, language) });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[place, minutes].filter((part) => part !== null).join(". ")}
      hitSlop={12}
      onPress={() =>
        router.push({ pathname: "/event/[eventId]/maps", params: { eventId, ...pin } })
      }
      style={({ pressed }) => [s.place, pressed && s.pressed]}
    >
      <QuestFacts quest={quest} />
      <Ionicons
        name={rtl ? "chevron-back" : "chevron-forward"}
        size={16}
        color={c.leather}
        aria-hidden
      />
    </Pressable>
  );
}

/** The organizer's tip, for who wants one: closed until it is asked for. */
function Tip({ text }: Readonly<{ text: string }>) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <View style={s.tip}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((now) => !now)}
        style={({ pressed }) => [s.ask, pressed && s.pressed]}
      >
        <Art name={IDEA_ART.idea} size={30} />
        <AppText variant="label" style={s.fill}>
          {t("moment.tip")}
        </AppText>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={18}
          color={c.leather}
          aria-hidden
        />
      </Pressable>
      <Fold open={open}>
        <AppText own style={s.answer}>
          {text}
        </AppText>
      </Fold>
    </View>
  );
}

function useSpeech(timeZone: string): Speech {
  const { t, language } = useI18n();
  return { t, language, timeZone, live: useLive(), now: useClock() };
}

/** What it is worth; for an answer in review that is settled already, whatever has begun or ended since. */
const worth = (quest: Quest): Quest =>
  quest.waitingPoints === null ? quest : { ...quest, points: quest.waitingPoints };

/** What a quest is and what it is worth, and what is good to know before it. */
function About({ quest, timeZone }: Pick<EntryProps, "quest" | "timeZone">) {
  const speech = useSpeech(timeZone);
  const { t, language } = speech;
  const why = whyNot(quest, speech, platform);
  const boost = boostOf(quest, speech);
  const description = textIn(quest.description, language);
  const tip = quest.tip === null ? "" : textIn(quest.tip, language);
  const chips = chipsOf(quest, speech);
  return (
    <View style={s.about}>
      <View style={s.head}>
        <Enter rise={10}>
          <Picture quest={quest} />
        </Enter>
        {quest.waiting > 0 ? (
          <AppText variant="label" style={s.review}>
            {t("town.inReview")}
          </AppText>
        ) : null}
        <AppText variant="title" accessibilityRole="header" style={s.title}>
          {textIn(quest.title, language)}
        </AppText>
        {boost === null ? (
          <QuestValue quest={worth(quest)} />
        ) : (
          <View style={s.chips}>
            <QuestValue quest={quest} />
            <Tag tone="hot" art={IDEA_ART.doublePoints} label={boost} />
          </View>
        )}
        {chips.length === 0 ? null : (
          <View style={s.chips}>
            {chips.map(({ key, ...chip }) => (
              <Tag key={key} {...chip} />
            ))}
          </View>
        )}
        <Whereabouts quest={quest} />
      </View>
      {description === "" ? null : <AppText own>{description}</AppText>}
      {tip === "" ? null : <Tip text={tip} />}
      {why === null ? null : <Note {...why} />}
    </View>
  );
}

type AfterProps = Readonly<{ quest: Quest; onBack: () => void }>;

/**
 * Under where it is played: what the player thought of it, the way back while there is nothing to play, and the ways to
 * say that something is wrong with it.
 */
function After({ quest, onBack }: AfterProps) {
  const { t, language } = useI18n();
  const { eventId, helpOn } = useEvent();
  const plays = quest.state === "open" && quest.waiting === 0;
  return (
    <View style={s.after}>
      {isSpent(quest) ? null : <QuestRating quest={quest} />}
      {plays ? null : <Button kind="text" label={t("moment.backToTrail")} onPress={onBack} />}
      <View style={s.ways}>
        <ReportButton subject={{ kind: "quest", targetId: quest.id }} />
        {helpOn ? (
          <Button
            kind="text"
            label={t("trail.askTeam")}
            onPress={() =>
              router.push({
                pathname: "/event/[eventId]/help",
                params: {
                  eventId,
                  kind: "problem",
                  questId: quest.id,
                  questTitle: textIn(quest.title, language),
                },
              })
            }
          />
        ) : null}
      </View>
    </View>
  );
}

/** One quest (FR-222): what it is, the place where it is played, and what comes under it. Play can have all the room. */
export function QuestPage({
  onBack,
  ...entry
}: Omit<EntryProps, "onPlay"> & Pick<AfterProps, "onBack">) {
  const { quest, timeZone } = entry;
  const [playing, setPlaying] = useState(false);
  return (
    <View style={s.page}>
      <Fold open={!playing}>
        <About quest={quest} timeZone={timeZone} />
      </Fold>
      <View style={s.entry}>
        <QuestEntry {...entry} onPlay={setPlaying} />
      </View>
      <Fold open={!playing}>
        <After quest={quest} onBack={onBack} />
      </Fold>
    </View>
  );
}

const s = StyleSheet.create({
  // No gap here: a part that folds away takes its own space with it.
  page: { flexGrow: 1 },
  about: { gap: 14, paddingBottom: 16 },
  entry: { gap: 14 },
  after: { gap: 8, paddingTop: 16 },
  head: { alignItems: "center", gap: 8 },
  title: { fontSize: 25, lineHeight: 37, textAlign: "center" },
  // Clear of the hourglass, which hangs over the lower edge of the seal.
  review: { fontSize: 18, lineHeight: 27, marginTop: 8, textAlign: "center" },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  place: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" },
  pressed: { opacity: 0.7 },
  tip: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.ivory,
    overflow: "hidden",
  },
  ask: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
  },
  fill: { flex: 1 },
  answer: { paddingHorizontal: 14, paddingBottom: 14 },
  ways: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-evenly" },
});
