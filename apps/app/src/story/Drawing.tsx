import { StyleSheet, Text, View } from "react-native";
import { Painted } from "#src/art/Painted.tsx";
import { nameRuns } from "#src/event/full-name.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import type { Drawn, DrawnArt, DrawnPlate, DrawnText } from "#src/story/picture.ts";
import { useTheme } from "#src/theme/theme.tsx";

/** Where a part lies when a unit is this many points. */
const lies = (
  { x, y, width, height }: Readonly<{ x: number; y: number; width: number; height: number }>,
  unit: number,
) =>
  ({
    position: "absolute",
    left: x * unit,
    top: y * unit,
    width: width * unit,
    height: height * unit,
  }) as const;

function ArtPart({ part, unit }: Readonly<{ part: DrawnArt; unit: number }>) {
  const { within, opacity = 1 } = part;
  const mode = part.stretch === true ? "stretch" : "contain";
  if (within === undefined)
    return <Painted name={part.art} mode={mode} style={[lies(part, unit), { opacity }]} />;
  const { size } = within;
  const round = { x: within.x - size / 2, y: within.y - size / 2, width: size, height: size };
  const inside = { ...part, x: part.x - round.x, y: part.y - round.y };
  return (
    <View style={[lies(round, unit), s.round, { borderRadius: (size * unit) / 2 }]}>
      <Painted name={part.art} mode={mode} style={[lies(inside, unit), { opacity }]} />
    </View>
  );
}

const Plate = ({ part, unit }: Readonly<{ part: DrawnPlate; unit: number }>) => (
  <View
    style={[
      lies(part, unit),
      {
        backgroundColor: part.color,
        borderColor: part.edge,
        borderWidth: unit,
        borderRadius: part.radius * unit,
      },
    ]}
  />
);

const STANDS = { top: "flex-start", middle: "center", foot: "flex-end" } as const;
const FONTS = { heading: "display", label: "label", body: "body" } as const;

/** Words that belong to a picture: they are as large as the picture makes them, whatever size of text the phone has. */
function Words({ part, unit }: Readonly<{ part: DrawnText; unit: number }>) {
  const { text } = useTheme();
  return (
    <View style={[lies(part, unit), { justifyContent: STANDS[part.stands] }]}>
      <Text
        allowFontScaling={false}
        numberOfLines={part.lines}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        style={{
          fontFamily: text[FONTS[part.font]].fontFamily,
          fontSize: part.size * unit,
          lineHeight: part.line * unit,
          color: part.color,
          textAlign: "center",
          writingDirection: nameRuns(part.text),
        }}
      >
        {part.text}
      </Text>
    </View>
  );
}

function Part({ part, unit }: Readonly<{ part: Drawn; unit: number }>) {
  if (part.kind === "art") return <ArtPart part={part} unit={unit} />;
  return part.kind === "plate" ? (
    <Plate part={part} unit={unit} />
  ) : (
    <Words part={part} unit={unit} />
  );
}

/**
 * Draws the parts of a picture as views, `unit` points to a unit, over the whole box it is put into. It is the same in both
 * languages. What it says is said by whoever shows it.
 */
export const Drawing = ({ parts, unit }: Readonly<{ parts: readonly Drawn[]; unit: number }>) => (
  <Directed direction="ltr" style={StyleSheet.absoluteFill}>
    {parts.map((part, index) => (
      <Part key={index} part={part} unit={unit} />
    ))}
  </Directed>
);

const s = StyleSheet.create({ round: { overflow: "hidden" } });
