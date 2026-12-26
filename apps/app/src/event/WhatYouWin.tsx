import {
  formatNumber,
  publicPicturePath,
  type PublicPrize,
  type PublicReward,
} from "@questify/shared";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { api, apiOrigin } from "#src/api/app-session.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { Art } from "#src/art/Art.tsx";
import { rewardArt } from "#src/art/meaning.ts";
import { Amount } from "#src/components/Amount.tsx";
import { Section } from "#src/components/Card.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { useJoinCode } from "#src/event/BeforeStart.tsx";
import { Arriving } from "#src/event/OrganizerImage.tsx";
import { placeArt } from "#src/event/prize-art.ts";
import { fetchWinnings, type Winnings } from "#src/event/what-you-win.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

/** What there is to win, once it is read; nothing until then, and nothing when it cannot be read. */
function useWinnings(): Winnings | null {
  const code = useJoinCode();
  const [winnings, setWinnings] = useState<Winnings | null>(null);
  useFresh(
    useCallback(async () => {
      const read = code === undefined ? null : await fetchWinnings(api.session, code);
      if (read !== null) setWinnings(read);
    }, [code]),
  );
  return winnings;
}

/** "Rank 1", or "Ranks 4 to 10" for a prize that goes to several places. */
function usePlaces(): (prize: PublicPrize) => string {
  const { t, language } = useI18n();
  const number = (value: number) => formatNumber(value, language);
  return ({ rankFrom, rankTo }) =>
    rankFrom === rankTo
      ? t("town.rank", { rank: number(rankFrom) })
      : t("town.ranks", { from: number(rankFrom), to: number(rankTo) });
}

/** The organizer's picture of a reward; without one, or when it cannot be read, the picture we have for such a thing. */
function RewardPicture({ reward, code }: Readonly<{ reward: PublicReward; code: string }>) {
  const [lost, setLost] = useState(false);
  const { name, section, id, image } = reward;
  const ours = <Art name={rewardArt({ name, kind: "item", section })} size={44} />;
  if (!image || lost) return ours;
  return (
    <View aria-hidden style={s.photo}>
      <Arriving
        address={`${apiOrigin}${publicPicturePath(code, `prize-${id}`, "small")}`}
        resizeMode="cover"
        instead={ours}
        onLost={() => setLost(true)}
      />
    </View>
  );
}

/** What a player can win in an event that has not begun: the prizes of the ranking first, then rewards of the shop (R4). */
export function WhatYouWin() {
  const { t, language } = useI18n();
  const winnings = useWinnings();
  const places = usePlaces();
  const code = useJoinCode();
  if (winnings === null || code === undefined) return null;
  const { prizes, rewards } = winnings;
  if (prizes.length + rewards.length === 0) return null;
  return (
    <Section title={t("town.canWin")}>
      <Rows>
        {prizes.map((prize) => (
          <Row
            key={`rank:${prize.rankFrom}`}
            art={placeArt(prize)}
            title={textIn(prize.name, language)}
            note={places(prize)}
          />
        ))}
        {rewards.map((reward) => (
          <Row
            key={reward.id}
            lead={<RewardPicture reward={reward} code={code} />}
            title={textIn(reward.name, language)}
            end={
              <Amount
                amount={formatNumber(reward.price, language)}
                form="compact"
                variant="label"
              />
            }
          />
        ))}
      </Rows>
    </Section>
  );
}

const s = StyleSheet.create({
  photo: { width: 44, height: 44, borderRadius: 10, overflow: "hidden" },
});
