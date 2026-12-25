import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { CURRENCY_ART, IDEA_ART, questArt } from "#src/art/meaning.ts";
import { SpinningCoin } from "#src/components/motion.tsx";
import { knownIcon } from "#src/event/amount.ts";
import type { Award } from "#src/event/award.ts";
import { useTerms } from "#src/event/EventContext.tsx";
import { Breathe } from "#src/motion/Breathe.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Stamp } from "#src/motion/Stamp.tsx";

/** How far the light reaches beyond the seal. */
const GLOW = 2.1;

/** Its light, behind it and without a place of its own. */
function Light({ size, lit }: Readonly<{ size: number; lit: boolean }>) {
  const wide = size * GLOW;
  const over = (size - wide) / 2;
  return (
    <Enter when={lit} rise={0} from={0.8} style={{ position: "absolute", start: over, top: over }}>
      <Art name="light-lantern" size={wide} />
    </Enter>
  );
}

/**
 * The seal of one kind of quest. While a scan is being checked its faint outline waits, with the event's coin turning in
 * it. A seal that was won is there from the first frame, held over its place, and falls; then its light comes up. An
 * answer in review keeps a pale one with an hourglass, and one that was on record already is simply there.
 */
export function SealFace({
  type,
  size,
  mode,
  checked,
  landed,
  onLand,
}: Readonly<{
  type: string;
  size: number;
  mode: Award["mode"] | "checking";
  /** This seal began with a check: the coin turns until the seal covers it. */
  checked: boolean;
  landed: boolean;
  onLand: () => void;
}>) {
  const coin = CURRENCY_ART[knownIcon(useTerms().currency.icon)];
  const seal = <Art name={questArt(type).seal} size={size} ready />;
  if (mode === "waiting") {
    return (
      <View aria-hidden style={[s.face, { width: size, height: size }]}>
        <View style={s.pale}>{seal}</View>
        <Art name={IDEA_ART.time} size={54} style={s.hourglass} />
      </View>
    );
  }
  return (
    <View aria-hidden style={[s.face, { width: size, height: size }]}>
      <Light size={size} lit={landed} />
      {landed ? null : (
        <Breathe active={mode === "checking"} style={s.outline}>
          {seal}
        </Breathe>
      )}
      {checked && !landed ? <SpinningCoin size={size * 0.4} art={coin} /> : null}
      <View style={s.over}>
        {mode === "won" ? (
          <Stamp size={size} ring={c.gold} held onLand={onLand}>
            {seal}
          </Stamp>
        ) : null}
        {mode === "again" ? seal : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  face: { alignSelf: "center", alignItems: "center", justifyContent: "center" },
  over: { position: "absolute" },
  outline: { position: "absolute", opacity: 0.16 },
  pale: { opacity: 0.55 },
  hourglass: { position: "absolute", bottom: -14, end: -4 },
});
