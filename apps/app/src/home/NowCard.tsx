import { formatNumber } from "@questify/shared";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { eventName } from "#src/event/event-name.ts";
import { GateWindow } from "#src/home/GateWindow.tsx";
import type { HomeEvent, HomePoints } from "#src/home/home-reads.ts";
import { nowFacts, type Fact } from "#src/home/now-facts.ts";
import type { Now } from "#src/home/now.ts";
import { FIRST, type Road } from "#src/home/road.ts";
import { SkyWords } from "#src/home/SkyWords.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone } from "#src/motion/Skeleton.tsx";

const LINE = {
  when: "time-outline",
  until: "hourglass-outline",
  where: "location-outline",
} as const;

export function FactTag({ label, tone, about }: Fact) {
  return (
    <Tag raised label={label} tone={tone} {...(about === undefined ? {} : { icon: LINE[about] })} />
  );
}

/** The player's points in it, lying on its picture. */
function Points({ amount, spendable, icon }: HomePoints) {
  const { t, language } = useI18n();
  const number = formatNumber(amount, language);
  return (
    <View
      accessible
      accessibilityLabel={`${t(spendable ? "eventHome.balance" : "town.earned")} ${number}`}
    >
      <Tag raised label={number} lead={<Art name={CURRENCY_ART[icon]} size={20} />} />
    </View>
  );
}

const WAYS = {
  live: { words: "me.continue", to: "" },
  soon: { words: "home.open", to: "" },
  over: { words: "town.yourStory", to: "/recap" },
} as const;

/**
 * The event Home is about (`nowOf`): its name in the sky over the gate, and on the sand before it its picture in the arch
 * of that gate, with one way in. Whoever still waits for the organizer finds the way into the waiting room on the picture.
 */
export function NowCard({
  now,
  clock,
  road,
  arrived,
}: Readonly<{ now: Now<HomeEvent>; clock: number; road: Road; arrived: ReactNode }>) {
  const { t, language } = useI18n();
  const { state, event } = now;
  const name = eventName(event, language);
  const enter = (to: string) => () => router.replace(`/event/${event.id}${to}`);
  const way = state === "waiting" ? undefined : WAYS[state];
  return (
    <>
      <SkyWords road={road} title={name}>
        {nowFacts(now, clock, t, language).map((fact) => (
          <FactTag key={fact.label} {...fact} />
        ))}
      </SkyWords>
      {arrived}
      <Enter index={2} rise={24} style={first}>
        <Card
          bare
          style={s.card}
          {...(way === undefined ? { onPress: enter(""), label: name } : {})}
        >
          <GateWindow event={event} past={state === "over"} height={road.cover}>
            {event.points === null || state === "over" ? undefined : <Points {...event.points} />}
          </GateWindow>
          {way === undefined ? null : <Button label={t(way.words)} onPress={enter(way.to)} />}
        </Card>
      </Enter>
    </>
  );
}

/** The first card on its way: its paper and the arch of the gate stand already. */
export const NowOutline = ({ road }: Readonly<{ road: Road }>) => (
  <Card bare style={s.card}>
    <GateWindow event={null} height={road.cover} />
    <Bone height={50} />
  </Card>
);

/** The first card of the page, on the sand before the gate. */
export const first = { width: "100%", maxWidth: FIRST, alignSelf: "center" } as const;

const s = StyleSheet.create({
  card: { padding: 12, gap: 12, borderRadius: 24, boxShadow: "0 10px 26px #4A2C1044" },
});
