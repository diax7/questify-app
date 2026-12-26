import { EXPEDITION as c, type MemberSponsor } from "@questify/shared";
import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { TextRoom } from "#src/components/TextRoom.tsx";
import { PresentedBy } from "#src/event/PresentedBy.tsx";
import type { ShopReward } from "#src/event/shop-api.ts";
import { ToGo } from "#src/event/ToGo.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { boardOf, pushOf } from "#src/souk/board-light.ts";
import { Framed } from "#src/souk/Framed.tsx";
import { PriceTag } from "#src/souk/PriceTag.tsx";
import { BETWEEN, type Prize } from "#src/souk/shelves.ts";
import { Strip } from "#src/souk/Strip.tsx";
import { usePrizeWords } from "#src/souk/use-prize-words.ts";
import { sounds } from "#src/platform/sound.ts";

/** How far a picture stands on the upper face of the board. */
const STANDS = 7;

/** The one word a prize wears on its corner. */
const cornerOf = ({ tags }: ShopReward) =>
  (["limited", "popular", "new"] as const).find((tag) => tags[tag]);

type Clock = Readonly<{ now: number; zone: string }>;

/** Under its name (`children`) the price of a prize and how it stands, in cream on the wall. */
function Words({
  prize,
  words: { state, stock, ahead },
  sponsor,
  large,
  children,
}: Readonly<{
  prize: Prize;
  words: ReturnType<typeof usePrizeWords>;
  sponsor: MemberSponsor | undefined;
  large: boolean;
  children: ReactNode;
}>) {
  const { reward, glows, gone, missing } = prize;
  return (
    <View style={[s.words, large && s.beside]}>
      {children}
      <View style={s.line}>
        {gone ? null : <PriceTag price={reward.price} glows={glows} />}
        <AppText muted style={s.stock}>
          {stock}
        </AppText>
      </View>
      {ahead ? <ToGo slim price={reward.price} missing={missing} /> : null}
      {state === null ? null : <Tag {...state} />}
      <PresentedBy small sponsor={sponsor} />
    </View>
  );
}

type PrizeProps = Clock &
  Readonly<{
    prize: Prize;
    sponsor: MemberSponsor | undefined;
    onOpen: (reward: ShopReward) => void;
    /** The width of its place on the board. */
    width: number;
    /** It has the board for itself: its words stand beside it, not under the board. */
    alone: boolean;
    /** The height of the board between its picture and its words. */
    board: number;
  }>;

const sizeOf = (width: number, alone: boolean) => {
  const wide = alone ? Math.min(168, Math.round(width * 0.4)) : width;
  return { width: wide, height: Math.round(wide * (alone ? 0.78 : 0.72)) };
};

/** One prize: its picture on the board and its words, as one button that is called what can be read on it. */
function OnBoard({ prize, sponsor, onOpen, width, alone, board, now, zone }: PrizeProps) {
  const { t } = useI18n();
  const words = usePrizeWords(prize, { now, zone });
  const size = sizeOf(width, alone);
  const corner = prize.gone ? undefined : cornerOf(prize.reward);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t("market.details")}
      onPress={() => {
        sounds.cue("tap");
        onOpen(prize.reward);
      }}
      style={[{ width }, alone ? s.alone : { gap: board - STANDS - 8 }]}
    >
      {({ pressed }) => (
        <>
          <Framed prize={prize} lifted={pressed} {...size}>
            {corner === undefined ? null : (
              <View style={s.corner}>
                <TextRoom most={OVER_PICTURE}>
                  <Tag raised tone="hot" label={t(`rewards.tag.${corner}`)} />
                </TextRoom>
              </View>
            )}
          </Framed>
          <Words prize={prize} words={words} sponsor={sponsor} large={alone}>
            <AppText
              variant="label"
              numberOfLines={alone ? 3 : 2}
              style={[s.name, prize.gone && s.faded]}
            >
              {words.name}
            </AppText>
          </Words>
        </>
      )}
    </Pressable>
  );
}

/** One board of a shelf with the prizes that stand on it. The painted board lies behind them and runs from wall to wall. */
export const Board = memo(function Board({
  prizes,
  turn,
  room,
  width,
  sponsorOf,
  ...rest
}: Clock &
  Readonly<{
    prizes: readonly Prize[];
    /** Which board of the lane it is, counted from the top. */
    turn: number;
    /** The room for prizes, and the width of the whole lane. */
    room: number;
    width: number;
    sponsorOf: (rewardId: string) => MemberSponsor | undefined;
    onOpen: (reward: ShopReward) => void;
  }>) {
  const { rtl } = useI18n();
  const place = (room - BETWEEN * (prizes.length - 1)) / prizes.length;
  const alone = prizes.length === 1;
  const board = boardOf(width);
  const picture = sizeOf(place, alone);
  const spots = prizes.map(({ glows }, at) => ({
    at: (width - room) / 2 + at * (place + BETWEEN),
    width: picture.width,
    glows,
  }));
  return (
    <View style={s.board}>
      <Strip
        art="souk-shelf"
        width={width}
        height={board}
        push={pushOf(spots, { turn, width, rtl })}
        style={[s.behind, alone ? { bottom: AIR } : { top: picture.height - STANDS }]}
      />
      <View style={[s.row, { width: room }, alone && { paddingBottom: board - STANDS }]}>
        {prizes.map((prize) => (
          <OnBoard
            key={prize.reward.id}
            {...rest}
            prize={prize}
            width={place}
            alone={alone}
            board={board}
            sponsor={sponsorOf(prize.reward.id)}
          />
        ))}
      </View>
    </View>
  );
});

/** The air under a board, before the next one's goods. */
const AIR = 18;
/** How large the words over a picture may get, so that the prize is still seen. */
const OVER_PICTURE = 1.4;

const s = StyleSheet.create({
  board: { width: "100%", alignItems: "center", paddingBottom: AIR },
  behind: { position: "absolute" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: BETWEEN },
  alone: { flexDirection: "row", alignItems: "flex-end", gap: 14 },
  corner: { position: "absolute", top: 7, start: 7 },
  words: { flex: 1, gap: 8 },
  // They end above the wood the picture stands on.
  beside: { paddingBottom: STANDS + 5 },
  name: { fontSize: 16, lineHeight: 23 },
  faded: { color: c.sand, opacity: 0.75 },
  line: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  stock: { flexShrink: 1, fontSize: 14, lineHeight: 20 },
});
