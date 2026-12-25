import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";

/** A picture with its name under it, as one button. */
export function Tile({
  art,
  lead,
  label,
  said,
  onPress,
}: Readonly<{
  art?: ArtName;
  /** Something else than a picture of ours, such as a logo. */
  lead?: ReactNode;
  label: string;
  /** What a screen reader says when the name is not enough. */
  said?: string;
  onPress: () => void;
}>) {
  return (
    <Card onPress={onPress} label={said} style={s.tile}>
      {art === undefined ? lead : <Art name={art} size={52} />}
      <AppText variant="label" style={s.name}>
        {label}
      </AppText>
    </Card>
  );
}

/** Two or four stand in pairs, any other number three to a line, so no line ever holds one alone beside a full one. */
const across = (count: number): number => (count === 2 || count === 4 ? 2 : 3);

/** Tiles of one size beside each other; a last line that is not full keeps their width. */
export function Tiles({ children }: Readonly<{ children: ReactNode }>) {
  const tiles = Children.toArray(children).filter(isValidElement);
  const width = across(tiles.length);
  const lines = Array.from({ length: Math.ceil(tiles.length / width) }, (_, line) =>
    tiles.slice(line * width, (line + 1) * width),
  );
  return (
    <View style={s.lines}>
      {lines.map((line, at) => (
        <View key={at} style={s.line}>
          {line.map((tile) => (
            <View key={tile.key} style={s.cell}>
              {tile}
            </View>
          ))}
          {Array.from({ length: width - line.length }, (_, empty) => (
            <View key={`empty:${empty}`} style={s.cell} />
          ))}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  lines: { gap: 10 },
  line: { flexDirection: "row", gap: 10 },
  cell: { flex: 1 },
  tile: { flexGrow: 1, alignItems: "center", gap: 6, paddingVertical: 14, paddingHorizontal: 8 },
  name: { textAlign: "center", fontSize: 14, lineHeight: 20 },
});
