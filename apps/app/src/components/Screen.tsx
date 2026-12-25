import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NightBar } from "#src/components/NightBar.tsx";
import { PageBody, useBottomEdge, type BodyProps } from "#src/components/PageBody.tsx";
import { PageHeader, type Back } from "#src/components/PageHeader.tsx";
import { Sign, TextureLayer } from "#src/components/Realm.tsx";
import { SignalFrame, SignalStrip } from "#src/components/SignalStrip.tsx";
import { OnTone, type Tone } from "#src/components/Tone.tsx";
import { PlatformNotices } from "#src/home/PlatformNotices.tsx";
import { PracticeStrip } from "#src/operator/PracticeStrip.tsx";

type HeadingProps = Readonly<{
  title?: string | undefined;
  /** An inside page: where Back leads when it was opened from a link. A page without it is a first-level page. */
  back?: Back | undefined;
  /** What this page lets you do, at the end of its header: on an inside page at most one thing. */
  action?: ReactNode;
  /** The large title. A page without Back has it by itself. */
  large?: boolean | undefined;
  /** A smaller title, so the tools beside it have room. */
  fine?: boolean | undefined;
  /** The old way, with the title on a second line. It goes when the last screen has moved to `back` and `action`. */
  header?: ReactNode;
}>;

type ScreenProps = HeadingProps &
  BodyProps &
  Readonly<{
    /** A line about the whole page, such as `RehearsalStrip`: under the header, over the one about the connection. */
    strip?: ReactNode;
    tone?: Tone;
    /** A painted place instead of the plain paper or night: it fills the page behind its header and everything else. */
    backdrop?: ReactNode;
    /** To the edges, for a page that draws its own frame (`Arrival`, `Moment`). */
    immersive?: boolean;
  }>;

/** The frame of every page outside an event's tabs: its paper, its header, the strips under it, and room for the keyboard. */
export function Screen({
  tone = "paper",
  immersive = false,
  strip,
  backdrop,
  ...page
}: ScreenProps) {
  const { scroll, pull, footer, children, ...heading } = page;
  const night = tone === "night";
  // The page ends at the window's edge where something in it keeps clear of that edge itself.
  const ends = scroll === true || footer !== undefined || backdrop !== undefined;
  const { style, sides } = useFrame({ immersive, night, ends });
  const edge = useBottomEdge();
  return (
    <SafeAreaView edges={["top"]} style={[s.page, night && s.night]}>
      <Ground night={night} backdrop={backdrop} />
      <OnTone tone={tone}>
        <KeyboardAvoidingView behavior="padding" style={s.fill}>
          <View style={[s.content, style]}>
            <SignalFrame>
              <Top {...heading} strip={strip} />
              <PageBody scroll={scroll} pull={pull} footer={footer} sides={sides} edge={edge}>
                {children}
              </PageBody>
            </SignalFrame>
          </View>
        </KeyboardAvoidingView>
      </OnTone>
    </SafeAreaView>
  );
}

/** What a page lies on: the painted place it was given, or the plain paper or night. */
const Ground = ({
  night,
  backdrop,
}: Readonly<{ night: boolean }> & Pick<ScreenProps, "backdrop">) => (
  <>
    {backdrop ?? <TextureLayer name={night ? "dusk" : "paper"} />}
    {night ? <NightBar /> : null}
  </>
);

const SIDE = 18;
const BOOK = 24;

/** How a page stands in its window: with air at its sides, and in a wide window like an open book. */
function useFrame({ immersive, night, ends }: Record<"immersive" | "night" | "ends", boolean>) {
  const { width } = useWindowDimensions();
  if (immersive) return { style: null, sides: 0 };
  const book = width >= 860 && !night;
  return { style: [s.sides, book && s.book, ends && s.ends], sides: book ? BOOK : SIDE };
}

/** What stays at the top of a page. A page without a header says "No connection" itself, or not at all. */
function Top({ strip, ...heading }: HeadingProps & Pick<ScreenProps, "strip">) {
  const { title, back, header } = heading;
  const bare = [title, back, header].every((part) => part === undefined);
  return (
    <View>
      <View style={s.top}>
        {bare ? null : <Heading {...heading} />}
        <PracticeStrip />
        <PlatformNotices />
        {strip}
      </View>
      {bare ? null : <SignalStrip />}
    </View>
  );
}

function Heading({ title, back, action, large, fine, header }: HeadingProps) {
  if (header === undefined)
    return (
      <PageHeader
        title={title}
        back={back}
        action={action}
        large={large ?? back === undefined}
        fine={fine === true}
      />
    );
  return (
    <>
      {header}
      {title === undefined ? null : <Sign title={title} />}
    </>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.paper },
  night: { backgroundColor: c.night },
  fill: { flex: 1 },
  content: { flex: 1, width: "100%", alignSelf: "center" },
  sides: { maxWidth: 820, paddingHorizontal: SIDE, paddingVertical: 10, gap: 10 },
  top: { gap: 10 },
  book: {
    borderWidth: 1,
    backgroundColor: c.ivory,
    borderColor: c.rule,
    borderRadius: 24,
    overflow: "hidden",
    marginVertical: 16,
    paddingHorizontal: BOOK,
    paddingTop: 16,
  },
  ends: { paddingBottom: 0 },
});
