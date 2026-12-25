import { EXPEDITION as c, formatNumber, type QuestifyRanking as Ranking } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { PlaceMark } from "#src/climb/ClimbRow.tsx";
import { placeColumn } from "#src/climb/columns.ts";
import { placeSaid } from "#src/climb/player-row.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useWordScale } from "#src/components/TextRoom.tsx";
import { questifyRankingRows, type ShownQuestifyRow } from "#src/explore/ranking-api.ts";
import type { Board } from "#src/explore/use-explore.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** The height the mark of a place stands in, beside a face. */
const SEAT = 44;
/** In a window this wide a name has room beside its XP. In a narrower one, or with larger words, the XP goes under it. */
const ROOM_BESIDE = 370;

/** A player, and how wide the places of all of them are. */
type Shown = Readonly<{ row: ShownQuestifyRow; column: number }>;

function Lead({ row, column }: Shown) {
  const said = placeSaid(row, useI18n());
  return (
    <View style={s.lead}>
      <PlaceMark rank={row.rank} seat={SEAT} column={column} said={said} />
      <Avatar name={row.avatar} username={row.username} size={40} equipment={row.equipment} />
    </View>
  );
}

/** One player: place, face, name, the title they wear and their XP. A tap opens their profile, but not a hidden one's. */
function Place({ row, column }: Shown) {
  const { t, language } = useI18n();
  const beside = useWindowDimensions().width / useWordScale() >= ROOM_BESIDE;
  const open = () =>
    router.push({ pathname: "/people/[username]", params: { username: row.username } });
  const xp = (
    <AppText variant="label" numberOfLines={1} style={s.xp}>
      {t("explore.xp", { xp: formatNumber(row.xp, language) })}
    </AppText>
  );
  return (
    <View style={row.isMe ? s.mine : null}>
      <Row
        lead={<Lead row={row} column={column} />}
        title={row.hidden ? t("ranking.hiddenPlayer") : isolatedLtr(`@${row.username}`)}
        note={row.equipment.title?.name[language]}
        end={beside ? xp : undefined}
        facts={beside ? undefined : xp}
        onPress={row.hidden ? undefined : open}
      />
    </View>
  );
}

/** The places as given; without anybody on the board yet the podium stands empty. */
function Places({ ranking }: Readonly<{ ranking: Ranking }>) {
  const { t, language } = useI18n();
  const rows = questifyRankingRows(ranking);
  if (rows.length === 0) {
    return (
      <Card>
        <StateView size="section" art={IDEA_ART.ranking} title={t("explore.ranking.empty")} />
      </Card>
    );
  }
  const places = rows.map(({ rank }) => rank);
  const column = placeColumn(places, language);
  return (
    <Rows>
      {rows.map((row) => (
        <Place key={row.key} row={row} column={column} />
      ))}
    </Rows>
  );
}

/**
 * The Questify-wide ranking by XP on Explore (FR-611): All time and This month, the top 10 and the player's own place as
 * an 11th row. Nothing is shown while the platform has it switched off. `quiet`: the page says already that something
 * could not be read.
 */
export function QuestifyRanking({
  ranking: { scope, setScope, read },
  quiet,
}: Readonly<Pick<Board, "ranking"> & { quiet: boolean }>) {
  const { t } = useI18n();
  const answer = read.data;
  if (answer !== null && answer.kind !== "ranking") return null;
  // Another view keeps the last answer until its own is here: it is shown only for its own.
  const ranking = answer?.ranking.scope === scope ? answer.ranking : null;
  if (ranking === null && quiet) return null;
  return (
    <Section title={t("explore.ranking.title")}>
      <Segmented
        label={t("explore.ranking.title")}
        choices={[
          { id: "lifetime", label: t("explore.ranking.lifetime") },
          { id: "month", label: t("explore.ranking.month") },
        ]}
        chosen={scope}
        onChoose={setScope}
      />
      <Loaded read={{ ...read, data: ranking }} rows={5} size="section">
        {(shown) => <Places ranking={shown} />}
      </Loaded>
    </Section>
  );
}

const s = StyleSheet.create({
  lead: { flexDirection: "row", alignItems: "center", gap: 6 },
  mine: { backgroundColor: "#E8BC7033" },
  xp: { color: c.brassInk },
});
