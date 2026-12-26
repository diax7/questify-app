import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, type MemberSponsor } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { CurrencyIcon } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { PresentedBy, SponsorBanner } from "#src/event/PresentedBy.tsx";
import { Fact } from "#src/event/QuestFacts.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Changed } from "#src/trail/Changed.tsx";
import { Words } from "#src/trail/Scene.tsx";
import type { Prize, StageView } from "#src/trail/stage-state.ts";
import { SPANS, type Playing } from "#src/trail/trail-moment.ts";

/** The picture of a flag, up or down: its pole stands at the start of it. */
const FLAG = { size: 48, aspect: 163 / 288 };

/**
 * The flag of a stage stands in front of its sign and reaches over it: up once the stage is finished, and with a padlock
 * at its foot while it is shut.
 */
function Flag({ view, playing }: Readonly<{ view: StageView; playing: Playing | undefined }>) {
  const { rtl } = useI18n();
  return (
    <View style={s.flag}>
      <View style={[s.pole, rtl && s.turned]}>
        <Changed
          from="flag-down"
          to="flag-up"
          done={view.done}
          playing={playing}
          span={SPANS.lamp}
          leaves
          {...FLAG}
        />
      </View>
      {view.shut === null ? null : (
        <View style={s.lock}>
          <Art name={IDEA_ART.locked} size={28} />
        </View>
      )}
    </View>
  );
}

/** What finishing a stage pays: the event's coin and the number, or that it pays double now. */
export function PrizeTag({ prize }: Readonly<{ prize: Prize }>) {
  return <Tag {...prize} lead={prize.art === undefined ? <CurrencyIcon size={17} /> : null} />;
}

/** What stands under the name: why it is shut, its sum while it is folded, or how far the player is. */
function Standing({ view, folded }: Readonly<{ view: StageView; folded: boolean }>) {
  const { t } = useI18n();
  const { finished, total, shut, summary } = view;
  const told = shut ?? (folded ? summary : null);
  if (told !== null)
    return (
      <AppText muted numberOfLines={2} style={s.told}>
        {told}
      </AppText>
    );
  const count = view.done ? t("town.stageDone") : t("town.lit", { done: finished, total });
  return (
    <>
      <View style={s.meter}>
        <Meter value={view.done ? total : finished} goal={total} label={count} height={7} settled />
      </View>
      <AppText variant="label" style={s.count}>
        {count}
      </AppText>
    </>
  );
}

/**
 * The sign at the start of a stage: its flag, its name and how far the player is. The whole sign folds the stage's
 * quests away and brings them back (FR-230).
 */
export function StageSign({
  view,
  folded,
  sponsor,
  width,
  height,
  playing,
  onFold,
}: Readonly<{
  view: StageView;
  folded: boolean;
  sponsor: MemberSponsor | undefined;
  width: number;
  /** Of its row. */
  height: number;
  playing: Playing | undefined;
  onFold: () => void;
}>) {
  return (
    <Words box={{ x: 0, y: 14, width, height: height - 28 }} style={s.box}>
      <OnTone tone="night">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={view.said}
          accessibilityState={{ expanded: !folded }}
          aria-expanded={!folded}
          onPress={onFold}
          style={({ pressed }) => [s.sign, pressed && s.pressed]}
        >
          <SponsorBanner sponsor={sponsor} />
          <View style={s.words}>
            <View style={s.head}>
              <AppText variant="title" numberOfLines={1} style={s.name}>
                {view.name}
              </AppText>
              <Ionicons
                name={folded ? "chevron-down" : "chevron-up"}
                size={18}
                color={c.sand}
                aria-hidden
              />
            </View>
            <View aria-hidden style={s.line}>
              <Standing view={view} folded={folded} />
              {view.prize === null || view.shut !== null ? null : <PrizeTag prize={view.prize} />}
            </View>
            {view.facts.length === 0 ? null : (
              <View aria-hidden style={s.gifts}>
                {view.facts.map((fact) => (
                  <Fact key={fact.said} {...fact} gives />
                ))}
              </View>
            )}
            <PresentedBy unsaid small sponsor={sponsor} />
          </View>
          <Flag view={view} playing={playing} />
        </Pressable>
      </OnTone>
    </Words>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: 20, boxShadow: "0 8px 18px #1A0F0566" },
  sign: {
    flex: 1,
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.edge,
    backgroundColor: c.night,
  },
  pressed: { backgroundColor: "#1F4A41" },
  flag: { position: "absolute", start: 10, bottom: 4 },
  pole: { width: FLAG.size, height: FLAG.size / FLAG.aspect },
  turned: { transform: [{ scaleX: -1 }] },
  lock: { position: "absolute", bottom: -4, start: 14 },
  words: { gap: 2, marginStart: 50 },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { flex: 1, fontSize: 20, lineHeight: 30 },
  line: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 26 },
  meter: { flex: 1 },
  count: { fontSize: 13, lineHeight: 19 },
  gifts: { gap: 2 },
  told: { flexShrink: 1, fontSize: 13, lineHeight: 19 },
});
