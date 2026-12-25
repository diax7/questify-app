import { EXPEDITION as c } from "@questify/shared";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Painted } from "#src/art/Painted.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { Stamp } from "#src/motion/Stamp.tsx";
import { Drawing } from "#src/story/Drawing.tsx";
import { placeAt } from "#src/story/picture.ts";
import type { Hung } from "#src/story/sky.ts";

/**
 * What an evening came to, as it lands in the light like a seal: a picture, or else the number of a place. One that has
 * landed before (`plays` is false) is simply there. It lies in `Finish`.
 */
export function Landing({
  art,
  number,
  spot: { x, y, size },
  unit,
  plays = true,
  quiet = false,
  onLand,
}: Readonly<{
  art: ArtName | null;
  number: string | null;
  spot: Hung;
  unit: number;
  plays?: boolean;
  /** Without its sound, for what was won some time ago. */
  quiet?: boolean;
  onLand?: () => void;
}>) {
  const high = size * unit;
  // A place of many digits is wider than it is high.
  const room = { width: 2 * high, height: high };
  const parts = useMemo(
    () => (number === null ? [] : [placeAt(number, { x: size, y: size / 2, size })]),
    [number, size],
  );
  const what =
    art === null ? (
      <View style={room}>
        <Drawing unit={unit} parts={parts} />
      </View>
    ) : (
      <Painted name={art} mode="contain" style={{ width: high, height: high }} />
    );
  return (
    <Directed direction="ltr" style={StyleSheet.absoluteFill}>
      <View style={[s.placed, room, { left: (x - size) * unit, top: (y - size / 2) * unit }]}>
        {plays ? (
          <Stamp size={high} ring={c.gleam} quiet={quiet} onLand={onLand}>
            {what}
          </Stamp>
        ) : (
          what
        )}
      </View>
    </Directed>
  );
}

const s = StyleSheet.create({
  placed: { position: "absolute", alignItems: "center", justifyContent: "center" },
});
