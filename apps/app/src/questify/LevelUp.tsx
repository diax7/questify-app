import { EXPEDITION as c, joinList, type ProfileItem } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { EndsOnTap } from "#src/motion/EndsOnTap.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Stamp } from "#src/motion/Stamp.tsx";
import { beat, nativeDriver } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { usePresence } from "#src/motion/use-presence.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { sounds } from "#src/platform/sound.ts";
import { before, showing } from "#src/questify/dress.ts";
import { levelUpMessage, type LevelUp } from "#src/questify/level.ts";
import { LevelBadge } from "#src/questify/LevelBadge.tsx";
import { useWear } from "#src/questify/use-wear.ts";
import { WearButton } from "#src/questify/WearButton.tsx";
import { at, StageCard } from "#src/screens/CharacterStage.tsx";
import {
  centred,
  hallHeight,
  mirrored,
  stageRoom,
  type StageRoom,
} from "#src/screens/stage-room.ts";

/** The widest the stage gets, and what the sheet needs beside, above and under it. */
const WIDEST = 420;
const BESIDE = 38;
const AROUND = 270;
/** How far the light of the seal reaches beyond it; the crest has the same. */
const GLOW = 2.1;

/** As wide as the sheet, and never so high that its buttons would be off the screen. */
function useRoom(): StageRoom {
  const { width, height } = useWindowDimensions();
  const most = Math.min(WIDEST, width - BESIDE);
  return stageRoom("hall", Math.min(most, most * ((height - AROUND) / hallHeight(most))));
}

/**
 * The party, step by step, and over in a second: the crest is there as the sheet opens and is struck, it makes room for
 * whoever earned it, and what is new comes to them with its name and the button that puts it on.
 */
function useSteps() {
  const [struck, setStruck] = useState(false);
  const stands = useAfter(struck, beat.wait);
  const wears = useAfter(stands, beat.arrive + beat.press);
  const land = () => {
    setStruck(true);
    sounds.cue("level");
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };
  return { struck, stands, wears, land };
}

/** Struck large in the middle of the curtain, then it `goes` to its place on the plinth. */
function NewCrest({
  level,
  room,
  goes,
  onLand,
}: Readonly<{ level: number; room: StageRoom; goes: boolean; onLand: () => void }>) {
  const { rtl } = useI18n();
  const { value } = usePresence(goes, { native: nativeDriver });
  const { struck } = room;
  const place = rtl ? mirrored(room, room.crest) : room.crest;
  const [from, goal] = [centred(struck), centred(place)];
  const until = (end: number, start = 0) =>
    value.interpolate({ inputRange: [0, 1], outputRange: [start, end] });
  const way = [
    { translateX: until(goal.x - from.x) },
    { translateY: until(goal.y - from.y) },
    { scale: until(place.width / struck.width, 1) },
  ];
  return (
    <Animated.View style={[at(struck), { transform: way }]}>
      <Stamp size={struck.width} ring={c.gold} quiet held onLand={onLand}>
        <LevelBadge level={level} size={struck.width} />
      </Stamp>
    </Animated.View>
  );
}

function Light({ room: { struck }, lit }: Readonly<{ room: StageRoom; lit: boolean }>) {
  const { x, y } = centred(struck);
  const size = struck.width * GLOW;
  const place = { x: x - size / 2, y: y - size / 2, width: size, height: size };
  return (
    <Enter when={lit} rise={0} from={0.7} style={at(place)}>
      <Art name="light-lantern" size={size} />
    </Enter>
  );
}

type PartyProps = Readonly<{
  reached: LevelUp;
  me: Me;
  /** Everything has been shown. */
  onShown: () => void;
}>;

function Party({ reached, me, onShown }: PartyProps) {
  const { t, language } = useI18n();
  const room = useRoom();
  const { struck, stands, wears, land } = useSteps();
  const { level, title, items = [] } = reached;
  /** A new title stands on the plate below the character already, so it is not said a second time under it. */
  const named = items.filter(({ kind }) => kind !== "title").map(({ name }) => name);
  const news = items.length === 0 ? [title] : named;
  const equipment = showing(me.equipment, items);
  const look = {
    name: me.avatar,
    username: me.username,
    equipment: wears ? equipment : before(equipment, items),
  };
  const shown = useRef(onShown);
  shown.current = onShown;
  useEffect(() => {
    if (wears) shown.current();
  }, [wears]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={levelUpMessage(t, language, reached)}
    >
      <StageCard
        room={room}
        look={stands ? look : null}
        light={<Light room={room} lit={struck} />}
        over={<NewCrest level={level} room={room} goes={stands} onLand={land} />}
      >
        {news.length === 0 ? null : (
          <Enter when={wears} rise={6}>
            <AppText variant="title" maxFontSizeMultiplier={1.5} style={s.news}>
              {joinList(
                news.map((name) => name[language]),
                language,
              )}
            </AppText>
          </Enter>
        )}
      </StageCard>
    </View>
  );
}

/**
 * One press puts on everything that is new: the button comes with it, not before. Without anything new, or once it is
 * worn, going on is what is left to do.
 */
function Foot({
  items,
  shown,
  onClose,
}: Readonly<{ items: readonly ProfileItem[]; shown: boolean; onClose: () => void }>) {
  const { t } = useI18n();
  const { wears } = useWear();
  const open = items.length > 0 && !wears(items);
  return (
    <>
      {items.length === 0 ? null : (
        <View style={s.wear}>
          {shown ? (
            <Enter rise={6}>
              <WearButton items={items} />
            </Enter>
          ) : null}
        </View>
      )}
      <Button kind={open ? "text" : "primary"} label={t("common.continue")} onPress={onClose} />
    </>
  );
}

/**
 * A new level (FR-407), as a small party over the page it came on: its crest is struck on the player's own stage, the
 * character steps up with what the level gave, and one press puts it on for good. The first touch ends all motion; the
 * shade, the round button and Android's Back go on.
 */
export function LevelUpSheet({
  reached,
  onClose,
}: Readonly<{ reached: LevelUp | null; onClose: () => void }>) {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  const last = useRef(reached);
  if (reached !== null) last.current = reached;
  /** The level of which everything has been shown. */
  const [seen, setSeen] = useState<number | null>(null);
  const party = last.current;
  if (party === null || me === undefined) return null;
  const { level, items = [] } = party;
  return (
    <Sheet
      visible={reached !== null}
      title={t("level.number", { level })}
      tone="night"
      onClose={onClose}
      footer={<Foot key={level} items={items} shown={seen === level} onClose={onClose} />}
    >
      <EndsOnTap key={level} hugs>
        <Party reached={party} me={me} onShown={() => setSeen(level)} />
      </EndsOnTap>
    </Sheet>
  );
}

const s = StyleSheet.create({
  news: { textAlign: "center" },
  /** Its place is kept free, so nothing moves when it comes. */
  wear: { minHeight: 50, justifyContent: "center" },
});
