import { formatNumber } from "@questify/shared";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import type { Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import type { Stone } from "#src/questify/journey.ts";
import { levelProgress, type QuestifyLevel } from "#src/questify/level.ts";
import { TryOn } from "#src/questify/TryOn.tsx";
import { WearButton } from "#src/questify/WearButton.tsx";

/** How far a post is that was not reached yet. */
function WayThere({ mine, from }: Readonly<{ mine: QuestifyLevel; from: number }>) {
  const { t, language } = useI18n();
  const words = t("me.toGo", { xp: formatNumber(Math.max(0, from - mine.xp), language) });
  return (
    <View style={s.way}>
      <Meter value={levelProgress(mine, from)} goal={1} label={words} />
      <AppText variant="label" style={s.words}>
        {words}
      </AppText>
    </View>
  );
}

/** One post of the road, close: what the level gives, on the player's own character, to wear now or to walk to. */
export function PostSheet({
  stone,
  me,
  mine,
  onClose,
}: Readonly<{
  /** Null while none is open. */
  stone: Stone | null;
  me: Me;
  /** The level the player is on. */
  mine: QuestifyLevel;
  onClose: () => void;
}>) {
  const { t } = useI18n();
  // While it closes it still shows what it was opened for.
  const last = useRef(stone);
  if (stone !== null) last.current = stone;
  const shown = last.current;
  return (
    <Sheet
      visible={stone !== null}
      title={shown === null ? "" : t("level.number", { level: shown.level })}
      onClose={onClose}
    >
      {shown?.item == null ? null : (
        <View key={shown.level} style={s.all}>
          <TryOn item={shown.item} me={me} />
          {shown.owned ? (
            <WearButton items={[shown.item]} />
          ) : (
            <WayThere mine={mine} from={shown.xpFrom} />
          )}
        </View>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  all: { gap: 14, paddingBottom: 10 },
  way: { gap: 6 },
  words: { textAlign: "center" },
});
