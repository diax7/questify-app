import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { PageHeader } from "#src/components/PageHeader.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { Bell } from "#src/event/EventBar.tsx";
import { GAP, pictureHeight } from "#src/explore/board-room.ts";
import type { BoardPart } from "#src/explore/board.ts";
import { Poster, PosterOutline } from "#src/explore/Poster.tsx";
import { QuestifyRanking } from "#src/explore/QuestifyRanking.tsx";
import { useBoard, type Board } from "#src/explore/use-explore.ts";
import { MissingCard } from "#src/home/MissingCard.tsx";
import { PlatformNotices, useNotices } from "#src/home/PlatformNotices.tsx";
import { RoadFrame } from "#src/home/RoadFrame.tsx";
import { RoadSign, SIGN } from "#src/home/RoadSign.tsx";
import { FIRST, type Road } from "#src/home/road.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";

/** From this width of the column two posters hang beside each other. */
const TWO = 560;
/** The first title stands on the road itself, so far above the place of the first card that the small gate stays free. */
const LIFT = 26;
const UNDER = 8;

/** Whether two posters hang beside each other. */
const useWide = () => useWindowDimensions().width >= TWO + 40;

type Titled = Readonly<{ part: BoardPart; words: string | null }>;

/** The parts of the board and why their events hang together. The public ones need no title while they are the only ones. */
function useTitled({ parts, city }: Board): readonly Titled[] | null {
  const { t, language } = useI18n();
  const wordsOf = ({ kind }: BoardPart): string | null => {
    if (kind === "city" && city !== null) {
      return t("me.inCity", { city: textIn(city.name, language) });
    }
    if (kind === "suited") return t("forYou.title");
    return parts?.length === 1 ? null : t("me.moreEvents");
  };
  return parts && parts.map((part) => ({ part, words: wordsOf(part) }));
}

type Room = Readonly<{
  road: Road;
  titled: readonly Titled[] | null;
  plain: boolean;
  signed: boolean;
}>;

/** How high the pictures are on this window. `plain`: the board begins right on the road, under no other card. */
function usePictures({ road, titled, plain, signed }: Room): number {
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const wide = useWide();
  const most = Math.min(170, road.cover);
  if (!plain || wide) return most;
  const first = road.card + (signed ? SIGN + UNDER - LIFT : 0);
  // While the board is on its way it is taken for one with a single part.
  const parts = titled?.map(({ part }) => part.events.length) ?? [2];
  return pictureHeight({ first, end: height - bottom, parts, most });
}

function Posters({
  part,
  height,
  from,
}: Readonly<{ part: BoardPart; height: number; from: number }>) {
  const place = useWide() ? s.half : s.whole;
  return (
    <View style={s.posters}>
      {part.events.map((event, at) => (
        <Enter key={event.id} index={Math.min(from + at, 6)} style={place}>
          <Poster event={event} height={height} />
        </Enter>
      ))}
    </View>
  );
}

/** The board while its posters are on their way: a signed-in player's have a title over them. */
function BoardOutline({ height, signed }: Readonly<{ height: number; signed: boolean }>) {
  const place = useWide() ? s.half : s.whole;
  return (
    <Loading>
      <View style={s.part}>
        {signed ? <Bone width="46%" height={SIGN} radius={16} /> : null}
        <View style={s.posters}>
          {[1, 2].map((at) => (
            <View key={at} style={place}>
              <PosterOutline height={height} />
            </View>
          ))}
        </View>
      </View>
    </Loading>
  );
}

/** Events that hang together under their title. The first title lies on the painting, so it has a sign of its own. */
function Part({
  words,
  sign,
  children,
}: Readonly<{ words: string | null; sign: boolean; children: ReactNode }>) {
  if (words === null) return <>{children}</>;
  if (!sign) return <Section title={words}>{children}</Section>;
  return (
    <View style={s.part}>
      <RoadSign title={words} />
      {children}
    </View>
  );
}

/** The way to the next page, or that it did not come. */
function More({ more }: Pick<Board, "more">) {
  const { t } = useI18n();
  if (more === null) return null;
  return more.failed ? (
    <Card>
      <Failed size="section" onRetry={more.load} busy={more.busy} />
    </Card>
  ) : (
    <Button kind="quiet" label={t("home.more")} onPress={more.load} busy={more.busy} />
  );
}

/** Everything that hangs on the board, or what stands there instead. */
function Events({
  board: { missing, more },
  titled,
  height,
  signed,
}: Readonly<{
  board: Board;
  titled: readonly Titled[] | null;
  height: number;
  signed: boolean;
}>) {
  const { t } = useI18n();
  if (titled === null) return missing ? null : <BoardOutline height={height} signed={signed} />;
  if (titled.length === 0) {
    return (
      <Card>
        <StateView
          size="section"
          art={TAB_ART.explore}
          title={t("home.noPublic")}
          action={{ label: t("onboarding.scan"), onPress: () => router.push("/join-scan") }}
        />
      </Card>
    );
  }
  return (
    <>
      {titled.map(({ part, words }, at) => {
        const from = titled.slice(0, at).reduce((sum, one) => sum + one.part.events.length, 1);
        return (
          <Part key={part.kind} words={words} sign={signed && at === 0}>
            <Posters part={part} height={height} from={from} />
          </Part>
        );
      })}
      <More more={more} />
    </>
  );
}

/** What the player chose decides what hangs first: the way to change it. */
function Interests() {
  const { t } = useI18n();
  return (
    <OnTone tone="paper">
      <Rows>
        <Row
          icon="options-outline"
          title={t("forYou.choose")}
          onPress={() => router.push("/interests")}
        />
      </Rows>
    </OnTone>
  );
}

function SignIn() {
  const { t } = useI18n();
  return (
    <OnTone tone="paper">
      <Rows>
        <Row
          icon="log-in-outline"
          title={t("signIn.start")}
          onPress={() => router.push("/sign-in")}
        />
      </Rows>
    </OnTone>
  );
}

/** How the board begins: under news or a failure, or right on the road, and there with its first title on a sign. */
function usePlace(board: Board, road: Road, signedIn: boolean) {
  const notices = useNotices().length > 0;
  const titled = useTitled(board);
  const plain = !notices && !board.missing;
  // Before the board is there: a signed-in player's will have a title.
  const first = titled === null ? signedIn : typeof titled[0]?.words === "string";
  const signed = plain && first;
  return { notices, titled, signed, height: usePictures({ road, titled, plain, signed }) };
}

function Page({
  board,
  road,
  signedIn,
}: Readonly<{ board: Board; road: Road; signedIn: boolean }>) {
  const { state } = usePlayer();
  const { notices, titled, signed, height } = usePlace(board, road, signedIn);
  return (
    <View style={[s.page, { paddingTop: road.card - (signed ? LIFT : 0) }]}>
      {notices ? <PlatformNotices /> : null}
      <MissingCard read={board} />
      <Events board={board} titled={titled} height={height} signed={signed} />
      {signedIn ? (
        <>
          <Interests />
          <QuestifyRanking ranking={board.ranking} quiet={board.missing} />
        </>
      ) : null}
      {state.status === "signed_out" ? <SignIn /> : null}
    </View>
  );
}

function Explore({ signedIn }: Readonly<{ signedIn: boolean }>) {
  const { t } = useI18n();
  const board = useBoard(signedIn);
  return (
    <RoadFrame
      looks="roads"
      pull={board}
      bar={
        <View style={s.bar}>
          <PageHeader large title={t("nav.explore")} action={signedIn ? <Bell /> : undefined} />
        </View>
      }
    >
      {(road) => <Page board={board} road={road} signedIn={signedIn} />}
    </RoadFrame>
  );
}

/**
 * Explore (FR-833): further along the road, where other gates stand. The events anyone can open, first the ones in the
 * player's city, then what suits them, then the rest; and the Questify-wide ranking, which no event screen has (FR-612).
 */
export function ExploreScreen() {
  const { state } = usePlayer();
  // A page of its own for each person: nobody finds what was picked for the last one on this phone.
  return <Explore key={state.status} signedIn={state.status === "signed_in"} />;
}

const s = StyleSheet.create({
  bar: { flex: 1 },
  page: { gap: 18 },
  part: { gap: UNDER },
  posters: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: GAP },
  whole: { width: "100%", maxWidth: FIRST },
  half: { flexGrow: 1, flexBasis: "47%", maxWidth: "50%" },
});
