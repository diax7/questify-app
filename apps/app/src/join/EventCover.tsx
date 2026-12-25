import { EXPEDITION as c } from "@questify/shared";
import { useState } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import { apiOrigin } from "#src/api/app-session.ts";
import { coverArt } from "#src/art/meaning.ts";
import { ART } from "#src/art/registry.ts";
import type { CardFace } from "#src/join/door.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

export type Covered = Parameters<typeof coverArt>[0] & Pick<CardFace, "banner">;

/**
 * What is behind the gate: the event's own picture, and until it is here, or without one, the place this event has from
 * us. `past` is for an event that is over. It fills the box it stands in. Decorative.
 */
export function EventCover({ event, past = false }: Readonly<{ event: Covered; past?: boolean }>) {
  const moves = useReduceMotion() === false;
  const [own] = useState(() => new Animated.Value(0));
  const arrive = () =>
    Animated.timing(own, {
      toValue: 1,
      duration: moves ? beat.arrive : 0,
      easing: ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    }).start();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Image source={ART[coverArt(event)]} resizeMode="cover" fadeDuration={0} style={s.fill} />
      {event.banner === null ? null : (
        <Animated.Image
          source={{ uri: `${apiOrigin}${event.banner}` }}
          resizeMode="cover"
          // Android would unpack a large photo at its full size first.
          resizeMethod="resize"
          fadeDuration={0}
          onLoad={arrive}
          style={[s.fill, { opacity: own }]}
        />
      )}
      {past ? <View style={[StyleSheet.absoluteFill, s.veil]} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { position: "absolute", top: 0, start: 0, width: "100%", height: "100%" },
  veil: { backgroundColor: c.page, opacity: 0.55 },
});
