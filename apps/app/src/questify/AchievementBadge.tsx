import { EXPEDITION as c, type AchievementTier } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { badgeArt, IDEA_ART, MEDAL_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { Stamp } from "#src/motion/Stamp.tsx";
import type { NewMedal } from "#src/questify/use-new-medals.ts";

/** How much of the badge the medal on its corner takes, and how far it hangs below. */
const MARK = 0.44;
const HANG = 0.03;

/**
 * One achievement's badge with the medal of its tier on the corner. One that is not earned yet is a silhouette, and a
 * padlock stands where the medal will be (FR-708). A new medal is struck over what stood there. A badge this app version
 * has no picture of shows the name's first letter. Decorative: the text beside it, or the label the caller sets on the
 * row, names the achievement and tier.
 */
export function AchievementBadge({
  visualKey,
  tier,
  letter,
  size,
  news,
}: Readonly<{
  visualKey: string;
  tier: AchievementTier | null;
  letter: string;
  size: number;
  news?: NewMedal | undefined;
}>) {
  const art = badgeArt(visualKey);
  const mark = size * MARK;
  return (
    <View aria-hidden style={[s.middle, { width: size, height: size }]}>
      {art === null ? (
        <Letter letter={letter} size={size} />
      ) : (
        <Medallion art={art} size={size} earned={tier !== null} />
      )}
      <View style={[s.mark, { bottom: -size * HANG, width: mark, height: mark }]}>
        {tier !== null && tier === news?.tier ? null : (
          <Art name={tier === null ? IDEA_ART.locked : MEDAL_ART[tier]} size={mark} />
        )}
        {news === undefined ? null : (
          <View style={StyleSheet.absoluteFill}>
            <Stamp
              key={news.tier}
              size={mark}
              ring={c.gold}
              quiet={news.quiet}
              onLand={news.onLand}
            >
              <Art name={MEDAL_ART[news.tier]} size={mark} />
            </Stamp>
          </View>
        )}
      </View>
    </View>
  );
}

function Medallion({
  art,
  size,
  earned,
}: Readonly<{ art: ArtName; size: number; earned: boolean }>) {
  if (earned) return <Art name={art} size={size} />;
  return (
    <>
      <Art name={art} size={size} style={s.shape} />
      <Art name={art} size={size} style={s.trace} />
    </>
  );
}

function Letter({ letter, size }: Readonly<{ letter: string; size: number }>) {
  const round = size * 0.86;
  const fontSize = Math.max(12, Math.round(size * 0.38));
  return (
    <View style={[s.middle, s.blank, { width: round, height: round, borderRadius: round / 2 }]}>
      <OnTone tone="paper">
        <AppText
          variant="label"
          maxFontSizeMultiplier={1}
          style={{ fontSize, lineHeight: Math.round(fontSize * 1.4) }}
        >
          {letter}
        </AppText>
      </OnTone>
    </View>
  );
}

const s = StyleSheet.create({
  middle: { alignItems: "center", justifyContent: "center" },
  mark: { position: "absolute", end: 0 },
  shape: { position: "absolute", tintColor: c.ink, opacity: 0.22 },
  trace: { opacity: 0.3 },
  blank: { borderWidth: 2, borderColor: c.edge, backgroundColor: c.ivory },
});
