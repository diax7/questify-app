import { EXPEDITION as c } from "@questify/shared";
import { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { apiOrigin } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { Arriving } from "#src/event/OrganizerImage.tsx";
import { sizeFor } from "#src/event/organizer-images.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Win } from "#src/join/wins.ts";
import { Enter } from "#src/motion/Enter.tsx";

const GAP = 10;
/** A niche is a little higher than wide, like the gate it stands under. */
const HIGH = 1.05;
const FOOT = 18;
/** How far a fine line stands inside the edge, as on the button below. */
const LINE = 4;

const niche = (width: number, inset = 0) => ({
  borderTopStartRadius: width / 2 - inset,
  borderTopEndRadius: width / 2 - inset,
  borderBottomStartRadius: FOOT - inset,
  borderBottomEndRadius: FOOT - inset,
});

/** The picture we have for such a thing, on dark cloth in the light of a lantern. */
function Drawn({ win, size }: Readonly<{ win: Win; size: number }>) {
  return (
    <>
      <View style={[s.whole, s.middle]}>
        <Art name="light-lantern" size={size * 1.5} />
      </View>
      <Art name={win.art} size={size * 0.78} />
    </>
  );
}

/** The organizer's own picture of it, or ours. */
function Shown({ win, size }: Readonly<{ win: Win; size: number }>) {
  const [lost, setLost] = useState(false);
  const { picture } = win;
  if (picture === null || lost) return <Drawn win={win} size={size} />;
  return (
    <Arriving
      address={`${apiOrigin}${sizeFor(size) === "small" ? picture.small : picture.whole}`}
      resizeMode="cover"
      instead={<Drawn win={win} size={size} />}
      onLost={() => setLost(true)}
    />
  );
}

/** What can be won, in one row under its title: the best reason to join (FR-111). A tap shows one of them large. */
export function CardWins({ wins }: Readonly<{ wins: readonly Win[] }>) {
  const { t, language } = useI18n();
  const { width, height } = useWindowDimensions();
  const [near, setNear] = useState<Win>();
  const [open, setOpen] = useState(false);
  if (wins.length === 0) return null;
  const size = Math.floor((Math.min(width, 506) - 36 - 2 * GAP) / 3);
  const whole = Math.min(width - 36, height * 0.5, 420);
  return (
    <View style={s.wins}>
      <AppText variant="title" accessibilityRole="header" style={s.title}>
        {t("town.canWin")}
      </AppText>
      <View style={s.row}>
        {wins.map((win, index) => {
          const name = textIn(win.name, language);
          return (
            <Enter key={win.key} index={index} from={0.9}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={name}
                onPress={() => {
                  setNear(win);
                  setOpen(true);
                }}
                style={({ pressed }) => [s.win, { width: size }, pressed && s.pressed]}
              >
                <View style={[s.cloth, s.middle, { height: size * HIGH }, niche(size)]}>
                  <Shown win={win} size={size} />
                  <View style={[s.line, niche(size, LINE)]} />
                </View>
                <AppText variant="label" numberOfLines={1} style={s.name}>
                  {name}
                </AppText>
              </Pressable>
            </Enter>
          );
        })}
      </View>
      <Sheet
        visible={open}
        title={near === undefined ? "" : textIn(near.name, language)}
        onClose={() => setOpen(false)}
      >
        {near === undefined ? null : (
          <View style={[s.cloth, s.middle, s.large, { width: whole, height: whole }]}>
            <Shown key={near.key} win={near} size={whole} />
          </View>
        )}
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  wins: { gap: 6 },
  title: { fontSize: 17, lineHeight: 25, textAlign: "center" },
  row: { flexDirection: "row", justifyContent: "center", gap: GAP },
  win: { gap: 4 },
  pressed: { transform: [{ scale: 0.97 }] },
  whole: StyleSheet.absoluteFill,
  middle: { alignItems: "center", justifyContent: "center" },
  cloth: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: c.edge,
    backgroundColor: c.coffee,
    boxShadow: "0 5px 14px #8157202E",
  },
  large: { alignSelf: "center", marginVertical: 6, borderRadius: 24 },
  line: {
    position: "absolute",
    top: LINE,
    bottom: LINE,
    start: LINE,
    end: LINE,
    borderWidth: 1,
    borderColor: `${c.gleam}66`,
  },
  name: { fontSize: 12, lineHeight: 18, textAlign: "center" },
});
