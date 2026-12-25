import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Guide } from "#src/art/Guide.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { CodeSheet } from "#src/home/CodeRow.tsx";
import { first } from "#src/home/NowCard.tsx";
import type { Road } from "#src/home/road.ts";
import { SkyWords } from "#src/home/SkyWords.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";

/** The fennec on the sand beside the signpost, pointing the way in; the cards pass in front of it. */
export function AtSignpost({ road }: Readonly<{ road: Road }>) {
  const { x, top, size } = road.guide;
  return (
    <Directed direction="ltr" pointerEvents="none">
      <Enter index={2} rise={18} style={[s.guide, { left: x, top }]}>
        <View style={[s.shadow, { width: size * 0.5, height: size * 0.06 }]} />
        <Guide pose="point" size={size} />
      </Enter>
    </Directed>
  );
}

/**
 * Home without an event, which is the first screen many people see: the fennec stands at the signpost, and the one thing
 * to do is to come in, with the camera or with a code. Whoever was signed in until now signs in first (`ended`).
 */
export function JoinStart({
  road,
  ended,
  arrived,
}: Readonly<{ road: Road; ended: boolean; arrived: ReactNode }>) {
  const { t } = useI18n();
  const [typing, setTyping] = useState(false);
  return (
    <>
      <SkyWords road={road} title={t("trail.passport")} />
      {arrived}
      <Enter index={3} rise={24} style={first}>
        <Card style={s.card}>
          {ended ? (
            <Button label={t("signIn.start")} onPress={() => router.push("/sign-in")} />
          ) : null}
          <Button
            kind={ended ? "quiet" : "primary"}
            label={t("onboarding.scan")}
            onPress={() => router.push("/join-scan")}
          />
          <Button kind="quiet" label={t("arrival.typeCode")} onPress={() => setTyping(true)} />
        </Card>
      </Enter>
      <CodeSheet visible={typing} onClose={() => setTyping(false)} />
    </>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 24, gap: 12, boxShadow: "0 10px 26px #4A2C1044" },
  guide: { position: "absolute" },
  shadow: {
    position: "absolute",
    bottom: 1,
    alignSelf: "center",
    borderRadius: 60,
    backgroundColor: "#1B0F0550",
    boxShadow: "0 0 7px 2px #1B0F0550",
  },
});
