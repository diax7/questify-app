import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { usePlayer } from "#src/auth/player.tsx";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { QrCode } from "#src/components/QrCode.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { Swap } from "#src/motion/Swap.tsx";

const WIDEST = 340;
/** Beside the name and the line under the code. The code brings the white a scanner needs around it itself. */
const SIDE = 16;
const ROUND = 26;

/** As large as the window allows, and never so high that a phone on its side cuts the code. */
function useSizes() {
  const { width, height } = useWindowDimensions();
  const card = Math.min(width - 48, WIDEST, Math.max(240, height - 150));
  return { card, crest: height < 700 ? 56 : 72 };
}

/** As large as fits on one line: the person across the desk reads it too. */
const nameSize = (name: string, room: number): number =>
  Math.round(Math.max(18, Math.min(28, room / (name.length * 0.62))));

/** Whose code it is: their character on the upper edge, and their name. */
function Whose({ crest, room }: Readonly<{ crest: number; room: number }>) {
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  if (me === undefined) return <View style={s.nobody} />;
  const name = `@${me.username}`;
  const fontSize = nameSize(name, room);
  return (
    <View style={[s.whose, { marginTop: -crest / 2 }]}>
      <Avatar name={me.avatar} username={me.username} size={crest} equipment={me.equipment} />
      <AppText
        variant="label"
        style={[s.name, { fontSize, lineHeight: Math.round(fontSize * 1.35) }]}
      >
        {isolatedLtr(name)}
      </AppText>
    </View>
  );
}

/**
 * The player's own pass, held out to a stranger in any light: white, the code as large as it can be, and whose it is. It
 * says a person, as a prize's ticket says a thing, so the two are never taken for one another. `code` is null while it
 * is on its way. `foot` is a line under the code.
 */
export function CodeCard({
  code,
  label,
  foot,
}: Readonly<{ code: string | null; label: string; foot?: ReactNode }>) {
  const { card, crest } = useSizes();
  const box = { width: card, height: card };
  const outline = card * 0.8;
  return (
    <View style={[s.card, { width: card, marginTop: crest / 2 }]}>
      <OnTone tone="paper">
        <Whose crest={crest} room={card - 2 * SIDE} />
        {code === null ? (
          <View style={[box, s.waits]}>
            <Loading>
              <Bone width={outline} height={outline} />
            </Loading>
          </View>
        ) : (
          <Swap value={code} from={0.96} style={[box, s.code]}>
            {(shown) => <QrCode text={shown} size={card} label={label} />}
          </Swap>
        )}
        {foot === undefined ? null : <View style={s.foot}>{foot}</View>}
      </OnTone>
    </View>
  );
}

const s = StyleSheet.create({
  // White and not ivory: a scanner needs the contrast, and it is the brightest a page can be.
  card: {
    alignSelf: "center",
    alignItems: "center",
    borderRadius: ROUND,
    backgroundColor: "#ffffff",
    boxShadow: "0 10px 30px #8157202E, 0 2px 6px #8157201F",
  },
  // The white of the code itself is the room under the name, which stands over it.
  whose: { alignItems: "center", gap: 2, paddingHorizontal: SIDE, marginBottom: -12, zIndex: 1 },
  nobody: { height: 0 },
  code: { borderRadius: ROUND, overflow: "hidden" },
  waits: { alignItems: "center", justifyContent: "center" },
  foot: {
    alignSelf: "stretch",
    alignItems: "center",
    paddingHorizontal: 28,
    paddingBottom: 20,
    marginTop: -8,
  },
  name: { textAlign: "center", writingDirection: "ltr" },
});
