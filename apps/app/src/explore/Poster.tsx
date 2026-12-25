import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { eventName } from "#src/event/event-name.ts";
import { useClock } from "#src/event/use-clock.ts";
import { whereText } from "#src/event/where.ts";
import type { BoardEvent } from "#src/explore/board.ts";
import { DayLeaf } from "#src/explore/DayLeaf.tsx";
import { GateWindow } from "#src/home/GateWindow.tsx";
import { FactTag } from "#src/home/NowCard.tsx";
import { startFact, type Fact } from "#src/home/now-facts.ts";
import { phaseOf } from "#src/home/now.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Bone } from "#src/motion/Skeleton.tsx";

/** What lies on the picture: that it is on now, or that it begins today. A later day is on the leaf already. */
function useFact(event: BoardEvent): Fact | null {
  const { t, language } = useI18n();
  const now = useClock();
  if (phaseOf({ ...event, status: "active" }, now) === "live") {
    return { label: t("home.live"), tone: "good" };
  }
  const start = startFact(event, now, t, language);
  return start?.tone === "hot" ? start : null;
}

/** An event on the board: its gate with its own picture, its days, its name and where it is. One tap opens its card. */
export function Poster({ event, height }: Readonly<{ event: BoardEvent; height: number }>) {
  const { language } = useI18n();
  const fact = useFact(event);
  const name = eventName(event, language);
  const place = whereText(event, language);
  return (
    <Card
      bare
      style={s.poster}
      onPress={() =>
        router.push({
          pathname: "/join/[code]",
          params: { code: event.joinCode, via: "public_list" },
        })
      }
    >
      <GateWindow event={event} height={height}>
        {fact === null ? undefined : <FactTag {...fact} />}
      </GateWindow>
      <View style={s.words}>
        <DayLeaf event={event} />
        <View style={s.text}>
          <AppText variant="label" numberOfLines={3} style={s.name}>
            {name}
          </AppText>
          {place === "" ? null : (
            <View style={s.place}>
              <Ionicons name="location-outline" size={15} color={c.shade} aria-hidden />
              <AppText muted numberOfLines={2} style={s.where}>
                {place}
              </AppText>
            </View>
          )}
        </View>
      </View>
    </Card>
  );
}

/** A poster on its way: its paper and its arch hang already, and bones where its days and its name will stand. */
export function PosterOutline({ height }: Readonly<{ height: number }>) {
  return (
    <Card bare style={s.poster}>
      <GateWindow event={null} height={height} />
      <View style={s.words}>
        <Bone width={60} height={58} radius={12} />
        <View style={[s.text, s.bones]}>
          <Bone width="66%" height={16} radius={8} />
          <Bone width="48%" height={13} radius={7} />
        </View>
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  poster: { padding: 10, gap: 10, borderRadius: 22, boxShadow: "0 8px 22px #4A2C1038" },
  words: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 2 },
  text: { flex: 1, gap: 2 },
  bones: { gap: 10 },
  name: { fontSize: 17, lineHeight: 25 },
  place: { flexDirection: "row", alignItems: "center", gap: 4 },
  where: { flexShrink: 1, fontSize: 14, lineHeight: 21 },
});
