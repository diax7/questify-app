import {
  EXPEDITION as c,
  type DailyChallenge,
  type DailyWordGame,
  type OwnDaily,
} from "@questify/shared";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { challengeLine, gameTitle, wordLine } from "#src/daily/daily-lines.ts";
import { answeredCount, MAX_ATTEMPTS } from "#src/daily/daily-state.ts";
import type { TodayTile } from "#src/home/home-layout.ts";
import { StreakSheet } from "#src/home/StreakSheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { Stamp } from "#src/motion/Stamp.tsx";
import { dailyStreakText } from "#src/streaks/daily-streak.ts";
import { daysLabel } from "#src/streaks/days.ts";
import { spokenLabel } from "#src/streaks/lines.ts";

/** The seal of a day that was played: it falls when that became true since Home was last looked at, else it lies there. */
function Played({ done }: Readonly<{ done: boolean }>) {
  const before = useRef(done);
  const fresh = done && !before.current;
  if (!done) return null;
  const seal = <Art name={IDEA_ART.done} size={26} />;
  return (
    <View pointerEvents="none" style={s.seal}>
      {fresh ? (
        <Stamp size={26} ring={c.gold} quiet>
          {seal}
        </Stamp>
      ) : (
        seal
      )}
    </View>
  );
}

/** How far a game that was begun has come, at the foot of its tile, which says it in words. */
const Begun = ({ part }: Readonly<{ part: number | undefined }>) =>
  part === undefined ? null : (
    <View aria-hidden style={s.part}>
      <Meter value={part} goal={1} label="" height={5} settled />
    </View>
  );

function Tile({
  art,
  title,
  spoken,
  done,
  rests = false,
  part,
  alone,
  onPress,
}: Readonly<{
  art: ArtName;
  title: string;
  /** What a screen reader says for the title: the title, and where the player is in it. */
  spoken: string;
  done: boolean;
  /** Its light is not lit yet today. */
  rests?: boolean;
  /** How far a game that was begun has come, from 0 to 1. */
  part?: number | undefined;
  /** No other tile stands beside it: it is a line then. */
  alone: boolean;
  onPress: () => void;
}>) {
  return (
    <View style={s.tile}>
      <Card style={alone ? s.line : s.card} onPress={onPress}>
        <Art name={art} size={alone ? 40 : 50} style={rests ? s.resting : undefined} />
        <AppText
          variant="label"
          accessibilityLabel={spoken}
          numberOfLines={2}
          maxFontSizeMultiplier={1.4}
          style={alone ? undefined : s.name}
        >
          {title}
        </AppText>
        <Begun part={part} />
      </Card>
      <Played done={done} />
    </View>
  );
}

type Alone = Readonly<{ alone: boolean }>;

function StreakTile({ alone }: Alone) {
  const { t, language } = useI18n();
  const { state } = usePlayer();
  const [open, setOpen] = useState(false);
  const streak = state.status === "signed_in" ? state.me?.dailyStreak : undefined;
  if (streak === null || streak === undefined) return null;
  return (
    <>
      <Tile
        art={IDEA_ART.streak}
        title={streak.days === 0 ? t("profile.streak") : daysLabel(t, streak.days, language)}
        spoken={dailyStreakText(streak, t, language).label}
        done={streak.today}
        rests={!streak.today}
        alone={alone}
        onPress={() => setOpen(true)}
      />
      <StreakSheet streak={streak} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

function ChallengeTile({ challenge, alone }: Alone & Readonly<{ challenge: DailyChallenge }>) {
  const { t } = useI18n();
  const answered = answeredCount(challenge);
  const done = challenge.finished !== null;
  const title = gameTitle("challenge", challenge.period, t);
  return (
    <Tile
      art={IDEA_ART.dailyChallenge}
      title={title}
      spoken={spokenLabel([title, challengeLine(challenge, t)])}
      done={done}
      part={done || answered === 0 ? undefined : answered / challenge.questions.length}
      alone={alone}
      onPress={() => router.push("/daily-challenge")}
    />
  );
}

function WordTile({ word, alone }: Alone & Readonly<{ word: DailyWordGame }>) {
  const { t } = useI18n();
  const { play } = word;
  const done = play !== null && play.finished !== null;
  const title = gameTitle("word", word.period, t);
  return (
    <Tile
      art={IDEA_ART.dailyWord}
      title={title}
      spoken={spokenLabel([title, wordLine(word, t)])}
      done={done}
      part={play === null || done ? undefined : play.guesses.length / MAX_ATTEMPTS}
      alone={alone}
      onPress={() => router.push("/daily-word")}
    />
  );
}

/** Where a tile will stand while its game is on its way. */
function Coming() {
  return (
    <View style={s.tile}>
      <Loading>
        <Card style={[s.card, s.coming]}>
          <Bone width={46} height={46} radius={23} />
          <Bone width="72%" height={12} radius={6} />
        </Card>
      </Loading>
    </View>
  );
}

/** What there is to do today, side by side: the streak and the two small games. `daily` is null while it is on its way. */
export function TodayStrip({
  tiles,
  daily,
}: Readonly<{ tiles: readonly TodayTile[]; daily: OwnDaily | null }>) {
  const alone = tiles.length === 1;
  return (
    <View style={s.strip}>
      {tiles.map((tile) => {
        if (tile === "streak") return <StreakTile key={tile} alone={alone} />;
        if (daily === null) return <Coming key={tile} />;
        const { challenge, word } = daily;
        if (tile === "dailyWord") return word && <WordTile key={tile} word={word} alone={alone} />;
        return challenge && <ChallengeTile key={tile} challenge={challenge} alone={alone} />;
      })}
    </View>
  );
}

/** Today's tiles there are for this player: a game without anything today has none. */
export function tilesOf(
  streak: boolean,
  daily: OwnDaily | null,
  missing: boolean,
): readonly TodayTile[] {
  const game = (held: boolean) => (daily === null ? !missing : held);
  return [
    ...(streak ? (["streak"] as const) : []),
    ...(game(daily?.challenge != null) ? (["dailyChallenge"] as const) : []),
    ...(game(daily?.word != null) ? (["dailyWord"] as const) : []),
  ];
}

const s = StyleSheet.create({
  strip: { flexDirection: "row", gap: 10 },
  tile: { flex: 1 },
  card: {
    flexGrow: 1,
    alignItems: "center",
    gap: 4,
    // Two lines of a name fit, so the strip is as high in both languages.
    minHeight: 116,
    paddingHorizontal: 6,
    paddingTop: 12,
    paddingBottom: 10,
    borderRadius: 18,
  },
  line: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, paddingVertical: 10 },
  coming: { gap: 12 },
  name: { textAlign: "center", fontSize: 13, lineHeight: 19 },
  resting: { opacity: 0.42 },
  part: { position: "absolute", bottom: 8, start: 16, end: 16 },
  seal: { position: "absolute", top: -7, end: -5 },
});
