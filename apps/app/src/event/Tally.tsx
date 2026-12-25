import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { rankArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { CountingNumber } from "#src/components/motion.tsx";
import { Tag } from "#src/components/Tag.tsx";
import type { Home, RankingAnswer } from "#src/event/home-api.ts";
import { placeIn } from "#src/event/NextStep.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Bone } from "#src/motion/Skeleton.tsx";

type Standing = Extract<Home["standing"], { status: "active" }>;

function Cell({
  medal = null,
  label,
  spoken,
  under,
  onPress,
  children,
}: Readonly<{
  /** What the number has won. */
  medal?: ArtName | null;
  label: string;
  /** For a number that says too little by itself. */
  spoken?: string | undefined;
  /** What belongs to this number alone. */
  under?: ReactNode;
  onPress: () => void;
  /** The number. */
  children: ReactNode;
}>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken === undefined ? undefined : `${label}: ${spoken}`}
      onPress={onPress}
      style={({ pressed }) => [s.cell, pressed && s.pressed]}
    >
      <View style={s.number}>
        {medal === null ? null : <Art name={medal} size={30} />}
        {children}
      </View>
      <AppText muted style={s.label}>
        {label}
      </AppText>
      {under === undefined ? null : <View style={s.under}>{under}</View>}
    </Pressable>
  );
}

const openPage = (eventId: string, page: "history" | "ranking") => () =>
  router.push(`/event/${eventId}/${page}`);

/** The points, with what still waits for a check right under them. */
function Points({ home, standing }: Readonly<{ home: Home; standing: Standing }>) {
  const { t, language } = useI18n();
  const number = (value: number) => formatNumber(value, language);
  const waits = standing.pendingPoints;
  return (
    <Cell
      label={t(home.rankingOn ? "town.rankPoints" : "town.earned")}
      under={
        waits > 0 ? (
          // Without a picture its words stay on one line in half a card, also in Arabic.
          <Tag tone="hot" label={t("eventHome.pendingPoints", { points: number(waits) })} />
        ) : undefined
      }
      onPress={openPage(home.event.id, "history")}
    >
      <CountingNumber
        key={home.event.id}
        variant="title"
        style={s.figure}
        value={standing.score}
        format={number}
      />
    </Cell>
  );
}

/** The place: null for a player who really has none yet, undefined while nobody could say. */
function placeNow(ranking: RankingAnswer | undefined, eventId: string): number | null | undefined {
  const place = placeIn(ranking, eventId);
  const open = ranking === undefined || ranking.kind === "network";
  return place === null && open ? undefined : place;
}

/** The place, with its medal for the first three; a dash for a player who has none yet, never for one that is not known. */
function Place({
  eventId,
  ranking,
}: Readonly<{ eventId: string; ranking: RankingAnswer | undefined }>) {
  const { t, language } = useI18n();
  const place = placeNow(ranking, eventId);
  return (
    <Cell
      medal={typeof place === "number" ? rankArt(place) : null}
      label={t("board.position")}
      spoken={place === null ? t("eventHome.noRank") : undefined}
      onPress={openPage(eventId, "ranking")}
    >
      {place === undefined ? (
        <Bone width={34} height={22} radius={7} />
      ) : (
        <AppText variant="title" style={s.figure}>
          {place === null ? "–" : formatNumber(place, language)}
        </AppText>
      )}
    </Cell>
  );
}

/**
 * Where a player stands, in at most two numbers; each opens the page behind it. The coin stays with what can be spent, up
 * in the event's bar: these are the points the place is counted from, which an event may also lower by what was spent. Only
 * without a ranking they are simply all a player earned.
 */
export function Tally({
  home,
  standing,
  ranking,
}: Readonly<{ home: Home; standing: Standing; ranking: RankingAnswer | undefined }>) {
  return (
    <View style={s.box}>
      <Points home={home} standing={standing} />
      {home.rankingOn ? (
        <>
          <View style={s.line} />
          <Place eventId={home.event.id} ranking={ranking} />
        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "stretch",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.ivory,
    overflow: "hidden",
    boxShadow: "0 5px 16px #81572012",
  },
  cell: { flex: 1, alignItems: "center", paddingVertical: 14, paddingHorizontal: 8 },
  pressed: { backgroundColor: c.page },
  line: { width: 1, marginVertical: 14, backgroundColor: c.rule, opacity: 0.6 },
  number: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 38 },
  figure: { fontSize: 27, lineHeight: 38, color: c.ink },
  label: { fontSize: 13, lineHeight: 20, textAlign: "center" },
  under: { maxWidth: "100%", marginTop: 8 },
});
