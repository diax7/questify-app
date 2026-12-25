import { EXPEDITION as c } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { apiOrigin } from "#src/api/app-session.ts";
import { coverArt } from "#src/art/meaning.ts";
import { ART } from "#src/art/registry.ts";
import { Arriving } from "#src/event/OrganizerImage.tsx";
import { wholePicture } from "#src/event/organizer-images.ts";
import type { CardFace } from "#src/join/door.ts";

export type Covered = Parameters<typeof coverArt>[0] & Pick<CardFace, "banner">;

/**
 * The event's own picture; `children`, the place it has from us, where it cannot be had and where it takes long. A server
 * from before a size does not know its address: then the whole picture is asked for.
 */
function Own({ banner, children }: Readonly<{ banner: string; children: ReactNode }>) {
  const [address, setAddress] = useState<string | null>(banner);
  if (address === null) return children;
  const whole = wholePicture(address);
  return (
    <Arriving
      key={address}
      address={`${apiOrigin}${address}`}
      resizeMode="cover"
      instead={children}
      onLost={() => setAddress(whole === address ? null : whole)}
    />
  );
}

/**
 * What is behind the gate: the event's own picture, or for an event without one the place it has from us. `past` is for an
 * event that is over. It fills the box it stands in. Decorative.
 */
export function EventCover({ event, past = false }: Readonly<{ event: Covered; past?: boolean }>) {
  const { banner } = event;
  const ours = (
    <Image
      aria-hidden
      source={ART[coverArt(event)]}
      resizeMode="cover"
      fadeDuration={0}
      style={s.fill}
    />
  );
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      {banner === null ? (
        ours
      ) : (
        <Own key={banner} banner={banner}>
          {ours}
        </Own>
      )}
      {past ? <View style={[StyleSheet.absoluteFill, s.veil]} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { position: "absolute", top: 0, start: 0, width: "100%", height: "100%" },
  veil: { backgroundColor: c.page, opacity: 0.55 },
});
