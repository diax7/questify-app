import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { useSmallPhone } from "#src/components/small-phone.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Stamp } from "#src/motion/Stamp.tsx";
import { useAloud } from "#src/souk/aloud.ts";
import { Paper, Perforation } from "#src/souk/Paper.tsx";
import { useTear, type Tear } from "#src/souk/tear.ts";

/** The way the two pieces lie: beside each other on the lane, or one above the other where there is a page for it. */
type Along = "down" | "across";
type Piece = Readonly<{ along: Along; tear: Tear }>;

/** How far the small piece turns and falls when it comes off. */
const TURN = 6;
const FALL = 40;

/** The piece the player keeps: green while the ticket waits, and on the paper of a used one from then on. */
function Kept({
  along,
  tear,
  pales,
  landed,
  children,
}: Piece &
  Readonly<{
    pales: Animated.Value;
    /** The seal is on it, and the used paper lies over the green one. */
    landed: boolean;
    children: (used: boolean) => ReactNode;
  }>) {
  const { kept } = LIES[along];
  const tears = tear === "tears";
  return (
    <>
      {tear === "torn" ? null : (
        <Paper covered={landed} style={kept}>
          {children(false)}
        </Paper>
      )}
      {tear === "whole" ? null : (
        <>
          <Animated.View
            accessibilityRole={tears ? "alert" : undefined}
            aria-hidden={tears && !landed}
            style={[tears && s.over, { opacity: pales }]}
          >
            <Paper used style={[kept, tears && s.fill]}>
              {children(true)}
            </Paper>
          </Animated.View>
          <Perforation along={along} torn />
        </>
      )}
    </>
  );
}

/** The small piece, which falls off when the desk takes it. */
function Small({
  along,
  tear,
  width,
  falls,
  children,
}: Piece & Readonly<{ width: Width; falls: Animated.Value; children: ReactNode }>) {
  const { rtl } = useI18n();
  const whole = tear === "whole";
  const turn = `${rtl ? -TURN : TURN}deg`;
  const fall = {
    opacity: falls.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [
      { translateY: falls.interpolate({ inputRange: [0, 1], outputRange: [0, FALL] }) },
      { rotate: falls.interpolate({ inputRange: [0, 1], outputRange: ["0deg", turn] }) },
    ],
  };
  return (
    <Animated.View aria-hidden={!whole} pointerEvents={whole ? "auto" : "none"} style={fall}>
      <Paper style={[LIES[along].small, { width }]}>{children}</Paper>
      {whole ? <Perforation along={along} /> : null}
    </Animated.View>
  );
}

/** The desk's seal over the torn edge. It is `pressed` on while the ticket is torn, and was there before on a torn one. */
function Seal({ along, tear, pressed }: Piece & Readonly<{ pressed: boolean }>) {
  const size = SEALS[along];
  const torn = tear === "torn";
  if (!torn && !pressed) return null;
  const face = <Art name="check" size={size} />;
  return (
    <View pointerEvents="none" style={[s.seal, LIES[along].seal]}>
      {torn ? (
        face
      ) : (
        <Stamp size={size} ring={c.gold}>
          {face}
        </Stamp>
      )}
    </View>
  );
}

type Width = number | undefined;

/** The width of the small piece beside the other one: on a small phone the prize's name needs the room more. */
function useSmallWidth(along: Along): Width {
  const small = useSmallPhone();
  if (along === "across") return undefined;
  return small ? 78 : 92;
}

/** How large the seal is on either ticket. */
const SEALS = { down: 60, across: 72 } as const;
/** How far the seal of a large ticket stands from its end, and what the last line of its words leaves free for it. */
const SEAL_END = 18;
export const SEAL_ROOM = SEAL_END + SEALS.across + 12;

/**
 * A ticket: the piece the player keeps, and the small one the desk takes. Green while it waits and cream, torn and sealed
 * once it was used, so nobody ever takes the one for the other. `kept` draws the first piece for either, `children` are the
 * small one.
 */
export function Ticket({
  along,
  tear,
  sealed,
  said,
  stays,
  kept,
  children,
}: Piece &
  Readonly<{
    /** The desk handed the prize over. A ticket that ran out, or was given back, has no seal. */
    sealed: boolean;
    /** Read aloud when it has been torn in front of the player: the prize, and what became of it. */
    said: string;
    /** Torn while the player looked: what they keep stays as wide as it was, so nothing jumps when the tear is over. */
    stays?: boolean;
    kept: (used: boolean) => ReactNode;
    children: ReactNode;
  }>) {
  const { falls, pales, pressed, landed } = useTear(tear);
  useAloud(landed ? said : null);
  const width = useSmallWidth(along);
  const { frame, shade, room, beyond } = LIES[along];
  const piece = { along, tear };
  const torn = tear === "torn";
  // Room for the piece that fell off, or for the half of the seal that reaches over the edge.
  const edge = stays ? { marginEnd: width } : beyond;
  return (
    <View style={[frame, tear === "whole" && shade]}>
      <View style={[room, torn && sealed && edge]}>
        <Kept {...piece} pales={pales} landed={landed}>
          {kept}
        </Kept>
        {sealed ? <Seal {...piece} pressed={pressed} /> : null}
      </View>
      {torn ? null : (
        <Small {...piece} width={width} falls={falls}>
          {children}
        </Small>
      )}
    </View>
  );
}

const OUTER = 18;
const INNER = 9;
const s = StyleSheet.create({
  fill: { flex: 1 },
  over: { ...StyleSheet.absoluteFill },
  seal: { position: "absolute", zIndex: 2 },
});

/** The parts of a ticket in either way of lying. Where it is torn its corners are small, and it has no edge. */
const LIES = {
  down: StyleSheet.create({
    frame: { flexDirection: "row" },
    shade: { borderRadius: OUTER, boxShadow: "0 9px 20px #120803A6" },
    room: { flex: 1 },
    beyond: { marginEnd: SEALS.down / 2 + 4 },
    seal: { top: 0, bottom: 0, end: -SEALS.down / 2, justifyContent: "center" },
    kept: {
      flexGrow: 1,
      borderTopStartRadius: OUTER,
      borderBottomStartRadius: OUTER,
      borderTopEndRadius: INNER,
      borderBottomEndRadius: INNER,
      borderEndWidth: 0,
    },
    small: {
      flexGrow: 1,
      borderTopStartRadius: INNER,
      borderBottomStartRadius: INNER,
      borderTopEndRadius: OUTER,
      borderBottomEndRadius: OUTER,
      borderStartWidth: 0,
    },
  }),
  across: StyleSheet.create({
    frame: {},
    // Only below it: beside it the page would cut the shadow off.
    shade: { borderRadius: OUTER, boxShadow: "0 14px 16px -10px #3A241080" },
    room: {},
    beyond: {},
    // Over the torn edge, below the line with the name.
    seal: { bottom: -28, end: SEAL_END },
    kept: {
      borderTopStartRadius: OUTER,
      borderTopEndRadius: OUTER,
      borderBottomStartRadius: INNER,
      borderBottomEndRadius: INNER,
      borderBottomWidth: 0,
    },
    small: {
      borderTopStartRadius: INNER,
      borderTopEndRadius: INNER,
      borderBottomStartRadius: OUTER,
      borderBottomEndRadius: OUTER,
      borderTopWidth: 0,
    },
  }),
} as const;
