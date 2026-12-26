import { EXPEDITION as c, type MemberSponsor } from "@questify/shared";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Guide } from "#src/art/Guide.tsx";
import { pictureKind } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { PresentedBy } from "#src/event/PresentedBy.tsx";
import { QuestFacts } from "#src/event/QuestFacts.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Halo } from "#src/motion/Breathe.tsx";
import { At, Words, usePlace } from "#src/trail/Scene.tsx";
import { Disc, Worth } from "#src/trail/Stop.tsx";
import type { StopView } from "#src/trail/stop-state.ts";
import { SPANS, brought, type Playing } from "#src/trail/trail-moment.ts";
import { NEXT_DISC, partsOf, type Box, type StopRow } from "#src/trail/trail-path.ts";

type Parts = ReturnType<typeof partsOf>;

const HALO = 122;
/** The light of the fennec's lantern: wide on the ground, and brighter where it stands. */
const LIGHTS = [380, 220] as const;
const around = ({ x, y }: Parts["middle"], size: number): Box => ({
  x: x - size / 2,
  y: y - size / 2,
  width: size,
  height: size,
});

/** How the fennec comes to the next stop, once the light is there. */
const arrivalOf = (playing: Playing | undefined) => ({
  opacity: brought(playing, SPANS.next, [0, 1]),
  transform: [{ translateY: brought(playing, SPANS.next, [14, 0]) }],
});
/** The card stands in its place from the start, its name and its button ready to use, and brightens in that light. */
const wokenBy = (playing: Playing | undefined) => ({
  opacity: brought(playing, SPANS.next, [0.72, 1]),
});

/** The disc on which the fennec stands, with the light of its lantern on the ground. */
function Place({
  parts,
  type,
  view,
  arrival,
  lively,
}: Readonly<{
  parts: Parts;
  type: string;
  view: StopView;
  arrival: ReturnType<typeof arrivalOf>;
  lively: boolean;
}>) {
  const { rtl } = useI18n();
  const { x, y } = parts.middle;
  const { opacity } = arrival;
  return (
    <>
      {LIGHTS.map((size) => (
        <At key={size} box={around({ x, y: y - 40 }, size)}>
          <Animated.View style={{ opacity }}>
            <Art name="light-lantern" size={size} />
          </Animated.View>
        </At>
      ))}
      <At box={around(parts.middle, HALO)}>
        <Animated.View style={[s.halo, { opacity }]}>
          <Halo active={lively} size={HALO} color={c.gold} />
        </Animated.View>
      </At>
      <At box={parts.disc}>
        <Disc type={type} view={view} size={NEXT_DISC} />
        <Animated.View style={[s.edge, { opacity }]} />
      </At>
      <At box={parts.guide}>
        <Animated.View style={arrival}>
          <Guide pose="lantern" size={100} lively={lively} flip={parts.atStart === rtl} />
        </Animated.View>
      </At>
    </>
  );
}

/** The next stop (ADR-845): the fennec waits there with its lantern, and the one button of the trail. */
export function NextStop({
  row,
  view,
  sponsor,
  width,
  words,
  playing,
  onOpen,
}: Readonly<{
  row: StopRow;
  view: StopView;
  sponsor: MemberSponsor | undefined;
  width: number;
  words: number;
  /** The road that leads here catches light now: this stop comes to life when the light arrives. */
  playing: Playing | undefined;
  onOpen: (questId: string) => void;
}>) {
  const { t } = useI18n();
  const place = usePlace();
  const parts = partsOf(row, width, words);
  const arrival = arrivalOf(playing);
  const { id } = row.quest;
  const type = pictureKind(row.quest);
  const start = t("town.start");
  return (
    <>
      <Place
        parts={parts}
        type={type}
        view={view}
        arrival={arrival}
        lively={playing === undefined}
      />
      <Pressable
        accessible={false}
        focusable={false}
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        onPress={() => onOpen(id)}
        style={place(parts.disc)}
      />
      <Words box={parts.card} style={s.words}>
        <Animated.View style={wokenBy(playing)}>
          <Card tone="glow" style={s.card}>
            <View style={s.text}>
              <AppText variant="label" numberOfLines={3} style={s.title}>
                {view.title}
              </AppText>
              <Worth view={view} />
              <QuestFacts quest={row.quest} />
              <PresentedBy small sponsor={sponsor} />
            </View>
            <Button
              label={start}
              accessibilityLabel={`${start}: ${view.said}`}
              onPress={() => onOpen(id)}
            />
          </Card>
        </Animated.View>
      </Words>
    </>
  );
}

const s = StyleSheet.create({
  halo: { width: HALO, height: HALO },
  edge: {
    ...StyleSheet.absoluteFill,
    borderRadius: NEXT_DISC / 2,
    borderWidth: 3,
    borderColor: c.gold,
  },
  words: { justifyContent: "flex-end" },
  card: { padding: 12, gap: 8 },
  text: { gap: 3 },
  title: { fontSize: 17, lineHeight: 24 },
});
