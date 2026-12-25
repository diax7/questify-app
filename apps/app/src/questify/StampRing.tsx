import { EXPEDITION as c, stampLogoPath, type LocalizedText } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { apiOrigin } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { printArt, rankArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { PASSPORT_LOGO } from "#src/event/organizer-images.ts";
import { Arriving, OrganizerImage } from "#src/event/OrganizerImage.tsx";

/** The usual size of a stamp, and what of it the logo takes, or the print, which fills the ring. */
export const STAMP = 112;
const INSIDE = 0.5;
const PRINT = 0.75;

/** The rim of a stamp in its ink: a scalloped edge and a fine line within. What stands in it is not turned into ink. */
export function StampRing({
  size = STAMP,
  ink,
  turn = 0,
  children,
}: Readonly<{ size?: number; ink: string; turn?: number; children?: ReactNode }>) {
  const ring = (width: number) => ({
    width,
    height: width,
    borderRadius: width / 2,
    borderColor: ink,
  });
  return (
    <View style={[s.middle, { width: size, height: size, transform: [{ rotate: `${turn}deg` }] }]}>
      <View style={[s.over, s.edge, ring(size)]} />
      <View style={[s.over, s.rim, { margin: size * 0.045 }, ring(size * 0.91)]} />
      <View style={[s.over, s.line, { margin: size * 0.09 }, ring(size * 0.82)]} />
      {children}
    </View>
  );
}

/** The first letter of an event without a logo, in the stamp's own ink. */
export function StampLetter({
  letter,
  size,
  ink,
}: Readonly<{ letter: string; size: number; ink: string }>) {
  return (
    <AppText
      variant="display"
      maxFontSizeMultiplier={1}
      style={{ color: ink, fontSize: size * 0.8, lineHeight: size * 1.2 }}
    >
      {letter}
    </AppText>
  );
}

const boxOf = (width: number) => ({ width, height: width, borderRadius: width * 0.2 });

/** The logo on another player's stamp: a public picture at an address of its own. Where it is lost, `children` stand. */
function PublicLogo({
  logoId,
  width,
  children,
}: Readonly<{ logoId: string; width: number; children: ReactNode }>) {
  const [lost, setLost] = useState(false);
  if (lost) return <>{children}</>;
  return (
    <View style={[s.cut, boxOf(width)]}>
      <Arriving
        address={`${apiOrigin}${stampLogoPath(logoId)}`}
        resizeMode="contain"
        onLost={() => setLost(true)}
      />
    </View>
  );
}

type MarkProps = Readonly<{
  eventId?: string | undefined;
  name: LocalizedText;
  logo?: boolean | undefined;
  logoId?: string | null | undefined;
  letter: string;
  size?: number;
  ink: string;
}>;

/**
 * The event's own logo (FR-709). An event without one has its picture there as a print in the stamp's ink, the same in
 * both languages. Another player's stamp names no event: it has the logo the server gives it, else the first letter.
 */
export function StampMark({ eventId, name, logo, logoId, letter, size = STAMP, ink }: MarkProps) {
  const inside = size * INSIDE;
  const first = <StampLetter letter={letter} size={inside} ink={ink} />;
  if (eventId === undefined)
    return typeof logoId === "string" ? (
      <PublicLogo logoId={logoId} width={inside}>
        {first}
      </PublicLogo>
    ) : (
      first
    );
  if (logo !== true)
    return (
      <Art name={printArt({ id: eventId, name })} size={size * PRINT} style={{ tintColor: ink }} />
    );
  return (
    <OrganizerImage
      eventId={eventId}
      imageId={PASSPORT_LOGO}
      label=""
      resizeMode="contain"
      style={boxOf(inside)}
      fallback={first}
    />
  );
}

/** The medal of a place on the podium, pressed onto the edge of the stamp. */
export function StampMedal({ rank, size = STAMP }: Readonly<{ rank: number; size?: number }>) {
  const medal = rankArt(rank);
  return medal === null ? null : <Art name={medal} size={size * 0.38} style={s.medal} />;
}

/** Where the next stamp will be. */
export function EmptyPlace({ size = STAMP }: Readonly<{ size?: number }>) {
  return (
    <View style={[s.middle, s.empty, { width: size, height: size, borderRadius: size / 2 }]}>
      <View
        style={[s.hollow, { width: size * 0.8, height: size * 0.8, borderRadius: size * 0.4 }]}
      />
    </View>
  );
}

const s = StyleSheet.create({
  middle: { alignItems: "center", justifyContent: "center" },
  over: { position: "absolute", top: 0, start: 0 },
  edge: { borderWidth: 5, borderStyle: "dotted", opacity: 0.85 },
  rim: { borderWidth: 2.5, opacity: 0.9 },
  line: { borderWidth: 1, opacity: 0.6 },
  medal: { position: "absolute", bottom: -6, end: -8 },
  cut: { overflow: "hidden" },
  empty: { borderWidth: 1.5, borderStyle: "dashed", borderColor: c.edge, opacity: 0.75 },
  hollow: { borderWidth: 1, borderColor: c.edge, opacity: 0.45 },
});
