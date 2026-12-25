import { GAME_NAME_KEYS, targetWords } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { questArt } from "#src/art/meaning.ts";
import { Button } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Note } from "#src/components/Note.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { lastTry } from "#src/event/award.ts";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import type { RoundEnd } from "#src/event/finished-rounds.ts";
import {
  attemptsLine,
  isNotNow,
  levelLine,
  overLine,
  type RoundOver,
} from "#src/event/game-words.ts";
import {
  fetchGameSheet,
  sheetAction,
  unplayedRound,
  wasLast,
  type GameSheet,
} from "#src/event/games.ts";
import { LastTry } from "#src/event/LastTry.tsx";
import { NoRound } from "#src/event/NoRound.tsx";
import { isSpent } from "#src/event/quest-state.ts";
import { useSettling } from "#src/event/sending.ts";
import { useClock } from "#src/event/use-clock.ts";
import { useFinishedRound, useRoundEnd } from "#src/event/use-finished-rounds.ts";
import { useNewRound } from "#src/event/use-new-round.ts";
import { Sending, WaitingResult } from "#src/event/WaitingResult.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useRead } from "#src/questify/use-read.ts";

const { icon: PICTURE } = questArt("game");

/** Which game it is, what its level asks, and how many attempts are left. */
function Challenge({ sheet, rated }: Readonly<{ sheet: GameSheet; rated: boolean }>) {
  const { t, language } = useI18n();
  return (
    <View style={s.challenge}>
      <Rows>
        <Row
          art={PICTURE}
          title={t(GAME_NAME_KEYS[sheet.game])}
          note={targetWords(t, sheet.target, language)}
        />
      </Rows>
      <View style={s.tags}>
        {rated ? null : <Tag label={levelLine(t, sheet.level)} />}
        <Tag label={attemptsLine(t, sheet, language)} icon="repeat-outline" />
      </View>
    </View>
  );
}

/** Play, or why not. A round that was opened and never begun can still be played, whatever its attempt was. */
function Play({
  quest,
  sheet,
  reread,
  onRefused,
}: Pick<EntryProps, "quest" | "onRefused"> & Readonly<{ sheet: GameSheet; reread: () => void }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const now = useClock();
  const { busy, none, start } = useNewRound(quest.id, (roundId) =>
    router.push({ pathname: "/event/[eventId]/game", params: { eventId, roundId } }),
  );
  const play = async () => {
    const why = await start(sheet);
    if (why === null) return;
    // The game's sheet knows these reasons itself, so it is read again and says them.
    if (isNotNow(why)) reread();
    else onRefused(why);
  };
  const action = sheetAction(sheet, now);
  const open = action.kind === "play" || unplayedRound(quest.id, Date.now()) !== undefined;
  if (!open) return <NoRound why={action} />;
  return (
    <>
      {none === null ? null : <NoRound why={none} alert />}
      <Button label={t("play.game.play")} busy={busy} onPress={() => void play()} />
    </>
  );
}

/**
 * A mini-game (T-305, FR-1806, FR-1807): what it asks, the attempts, and Play, which opens its screen. A round that was
 * played and is not counted yet stands in its place until it is (FR-1809, Q-180).
 */
export function GameEntry({ quest, onPaid, onRefused }: EntryProps) {
  const { t, language } = useI18n();
  const waiting = useFinishedRound(quest.id);
  const counted = useSettling();
  const [over, setOver] = useState<RoundOver | null>(null);
  const read = useRead(
    async () => (await fetchGameSheet(api.session, quest.id)) ?? null,
    [quest.id],
  );
  const ended = async (end: RoundEnd) => {
    if (end.kind === "passed") {
      onPaid(end);
    } else if (await wasLast(api.session, quest.id, end)) {
      onPaid(lastTry(end), { under: <LastTry end={end} /> });
    } else {
      setOver(end);
      read.retry();
    }
  };
  useRoundEnd(quest.id, (end) => void ended(end));
  if (counted) return <Sending />;
  if (waiting !== undefined) return <WaitingResult round={waiting} />;
  if (quest.state !== "open" && !isSpent(quest)) return null;
  return (
    <Loaded read={read} size="section" rows={1}>
      {(sheet) =>
        sheet === "update" ? (
          <NoRound why={{ kind: "update" }} />
        ) : (
          <>
            {over === null ? null : <Note art={PICTURE} text={overLine(t, over, language)} alert />}
            <Challenge sheet={sheet} rated={quest.difficulty !== null} />
            <Play quest={quest} sheet={sheet} reread={read.retry} onRefused={onRefused} />
          </>
        )
      }
    </Loaded>
  );
}

const s = StyleSheet.create({
  challenge: { gap: 10 },
  tags: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 },
});
