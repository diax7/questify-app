import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, type BannerSlide, type Language } from "@questify/shared";
import { useCallback } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { coverArt } from "#src/art/meaning.ts";
import { ART } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import {
  localIn,
  showDots,
  slideLabel,
  tapOutcome,
  type TapOutcome,
} from "#src/event/home-content.ts";
import type { Home } from "#src/event/home-api.ts";
import { useOpen } from "#src/event/HomeBlocks.tsx";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { outcomeArt } from "#src/event/outcome-art.ts";
import { Slider } from "#src/event/Slider.tsx";
import { daysText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

/** What one card of the banner says, in the player's language. */
type Face = Readonly<{
  image: string | null;
  title: string;
  subtitle: string;
  /** What a screen reader says of it. */
  said: string;
  outcome: TapOutcome | null;
}>;

/** The event whose banner it is; Questify's own banner belongs to none. */
type Shown = Parameters<typeof coverArt>[0];

/** The organizer's picture on a slide; without one, or when it cannot be read, the place this event has from us. */
function SlidePicture({ face, event }: Readonly<{ face: Face; event: Shown }>) {
  return (
    <View style={s.picture}>
      <OrganizerImage
        eventId={event.id}
        imageId={face.image}
        label={face.title}
        style={s.whole}
        fallback={
          <Image
            source={ART[coverArt(event)]}
            accessible={false}
            importantForAccessibility="no"
            resizeMode="cover"
            style={s.whole}
          />
        }
      />
    </View>
  );
}

/** The words of a slide, with a picture of where it leads when the banner has no pictures of its own. */
function SlideWords({ face, pictured }: Readonly<{ face: Face; pictured: boolean }>) {
  const { rtl } = useI18n();
  const art = pictured ? null : outcomeArt(face.outcome);
  return (
    <View style={s.words}>
      {art === null ? null : <Art name={art} size={56} />}
      <View style={s.text}>
        <AppText variant="title" style={s.title}>
          {face.title}
        </AppText>
        {face.subtitle === "" ? null : (
          <AppText muted style={s.subtitle}>
            {face.subtitle}
          </AppText>
        )}
      </View>
      {face.outcome === null ? null : (
        <Ionicons
          name={rtl ? "chevron-back" : "chevron-forward"}
          size={18}
          color={c.leather}
          aria-hidden
        />
      )}
    </View>
  );
}

/** One card: a picture where the banner has pictures, its words, and an arrow when it leads somewhere. */
function SlideCard({
  face,
  here,
  pictured,
  event,
  open,
}: Readonly<{
  face: Face;
  /** It is the one in view; the others cannot be reached. */
  here: boolean;
  pictured: boolean;
  event: Shown | undefined;
  open: (outcome: TapOutcome) => void;
}>) {
  const { outcome } = face;
  const card = (
    <Card bare style={s.card}>
      {pictured && event !== undefined ? <SlidePicture face={face} event={event} /> : null}
      <SlideWords face={face} pictured={pictured} />
    </Card>
  );
  if (outcome === null)
    return (
      <View accessible accessibilityLabel={face.said} style={s.fill}>
        {card}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={face.said}
      focusable={here}
      onPress={() => open(outcome)}
      style={({ pressed }) => [s.fill, pressed && s.pressed]}
    >
      {card}
    </Pressable>
  );
}

function Banner({
  faces,
  event,
  open,
}: Readonly<{
  faces: readonly Face[];
  event?: Shown;
  open: (outcome: TapOutcome) => void;
}>) {
  if (faces.length === 0) return null;
  const pictured = event !== undefined && faces.some((face) => face.image !== null);
  return (
    <Slider
      // Another number of slides is another banner; it starts again at its first one.
      key={faces.length}
      count={faces.length}
      slide={(index, here) => {
        const face = faces[index];
        return face === undefined ? null : (
          <SlideCard face={face} here={here} pictured={pictured} event={event} open={open} />
        );
      }}
    />
  );
}

type Reading = Readonly<{
  language: Language;
  untitled: string;
  /** "Slide 2 of 3", when there is more than one. */
  place: (n: number) => string;
  outcomeOf: (action: BannerSlide["action"]) => TapOutcome | null;
}>;

const faceOf = (slide: BannerSlide, n: number, reading: Reading): Face => ({
  image: slide.image ?? null,
  title: localIn(slide.title, reading.language),
  subtitle: localIn(slide.subtitle, reading.language),
  said: slideLabel(reading.place(n), slide, reading.language, reading.untitled),
  outcome: reading.outcomeOf(slide.action),
});

function useReading(
  total: number,
  outcomeOf: (action: BannerSlide["action"]) => TapOutcome | null,
): Reading {
  const { t, language } = useI18n();
  return {
    language,
    outcomeOf,
    untitled: t("home.banner.untitled"),
    place: (n) => (showDots(total) ? t("home.banner.slideOf", { n, total }) : ""),
  };
}

/**
 * The slides somebody wrote, for a page outside any event such as Questify home: words only. The caller says what a tap
 * leads to (`outcomeOf`) and how to open it.
 */
export function BannerSlider({
  slides,
  outcomeOf,
  open,
}: Readonly<{
  slides: readonly BannerSlide[];
  outcomeOf: (action: BannerSlide["action"]) => TapOutcome | null;
  open: (outcome: TapOutcome) => void;
}>) {
  const reading = useReading(slides.length, outcomeOf);
  return <Banner faces={slides.map((one, at) => faceOf(one, at + 1, reading))} open={open} />;
}

/**
 * An event's banner (FR-1829, FR-1023): first the event's own picture with its name and days, then the organizer's slides.
 * The picture alone stands there as it was made; without a picture or a slide there is no banner.
 */
export function BannerBlock({
  event,
  slides,
}: Readonly<{ event: Home["event"]; slides: readonly BannerSlide[] }>) {
  const { language } = useI18n();
  const { eventId, featureOn, images } = useEvent();
  const open = useOpen();
  const outcomeOf = useCallback(
    (action: BannerSlide["action"]) => tapOutcome(action, featureOn),
    [featureOn],
  );
  const own = images.banner;
  const first = own === null ? 0 : 1;
  const reading = useReading(slides.length + first, outcomeOf);
  const name = textIn(event.name, language);
  if (slides.length === 0)
    return own === null ? null : (
      <OrganizerImage eventId={eventId} imageId={own} size="medium" label={name} style={s.alone} />
    );
  const days = daysText(event, language);
  const poster: Face = {
    image: own,
    title: name,
    subtitle: days,
    said: [reading.place(1), name, days].filter((part) => part !== "").join(". "),
    outcome: null,
  };
  return (
    <Banner
      event={{ id: eventId, name: event.name }}
      open={open}
      faces={[
        ...(own === null ? [] : [poster]),
        ...slides.map((one, at) => faceOf(one, at + 1 + first, reading)),
      ]}
    />
  );
}

const s = StyleSheet.create({
  fill: { flexGrow: 1 },
  card: { flexGrow: 1 },
  pressed: { transform: [{ scale: 0.985 }] },
  picture: { width: "100%", aspectRatio: 2, maxHeight: 280, overflow: "hidden" },
  whole: { width: "100%", height: "100%" },
  words: { flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 18, lineHeight: 27 },
  subtitle: { fontSize: 14, lineHeight: 21 },
  alone: { width: "100%", aspectRatio: 3, borderRadius: 20 },
});
