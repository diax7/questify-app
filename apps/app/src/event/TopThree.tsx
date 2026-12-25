import { formatNumber } from "@questify/shared";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { rankArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { isolatedName } from "#src/event/full-name.ts";
import type { Ranking } from "#src/event/home-api.ts";
import { PODIUM_MAX, rankingRows, rowNames, type ShownRow } from "#src/event/ranking.ts";
import { Podium } from "#src/event/RankingPodium.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

type Props = Readonly<{ eventId: string; ranking: Ranking }>;

const topOf = (ranking: Ranking): readonly ShownRow[] => rankingRows(ranking).slice(0, 3);

function Leaders({ eventId, children }: Readonly<{ eventId: string; children: ReactNode }>) {
  const { t } = useI18n();
  return (
    <Section
      title={t("nav.ranking")}
      action={{
        label: t("journal.see"),
        onPress: () => router.push(`/event/${eventId}/ranking`),
      }}
    >
      {children}
    </Section>
  );
}

/** The names this event shows (FR-1842). Each keeps its own direction, and the line the side its language starts on. */
function nameOf(row: ShownRow, hidden: string): string {
  const names = rowNames(row);
  if (names === null) return hidden;
  return [names.first, names.second]
    .filter((name) => name !== null)
    .map(isolatedName)
    .join(" · ");
}

/** The medal of the first three, which a screen reader calls by its place. */
function Place({ rank }: Readonly<{ rank: number }>) {
  const { t, language } = useI18n();
  const medal = rankArt(rank);
  const place = formatNumber(rank, language);
  if (medal === null) return <AppText>{place}</AppText>;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t("town.rank", { rank: place })}>
      <Art name={medal} size={30} />
    </View>
  );
}

/** The top three as rows (FR-802); the player's own place stands in the tally. */
export function TopThree({ eventId, ranking }: Props) {
  const { t, language } = useI18n();
  return (
    <Leaders eventId={eventId}>
      <Rows>
        {topOf(ranking).map((row) => (
          <Row
            key={row.key}
            lead={
              <Avatar
                name={row.avatar}
                username={row.username}
                size={40}
                equipment={row.equipment}
              />
            }
            title={nameOf(row, t("ranking.hiddenPlayer"))}
            end={
              <View style={s.place}>
                {row.score === null ? null : (
                  <AppText variant="label">{formatNumber(row.score, language)}</AppText>
                )}
                <Place rank={row.rank} />
              </View>
            }
          />
        ))}
      </Rows>
    </Leaders>
  );
}

/** The same three on the ranking's podium (FR-1828). */
export function PodiumBlock({ eventId, ranking }: Props) {
  return (
    <Leaders eventId={eventId}>
      <Card style={s.podium}>
        <Podium top={topOf(ranking)} height={PODIUM_MAX} withScores={ranking.scores} />
      </Card>
    </Leaders>
  );
}

const s = StyleSheet.create({
  place: { flexDirection: "row", alignItems: "center", gap: 10 },
  // The steps stand on the card's lower edge.
  podium: { paddingHorizontal: 10, paddingBottom: 0 },
});
