"use client";

import {
  formatNumber,
  termFor,
  type EventTerms,
  type Language,
  type MessageKey,
  type NameDisplay,
} from "@questify/shared";
import { useEffect, useRef, useState, type RefObject } from "react";
import {
  Place,
  PlayerName,
  Portrait,
  RowWords,
  Slot,
  calledName,
} from "#src/components/BigScreenParts.tsx";
import { FootLine, Picture, WholeText } from "#src/components/VenueStage.tsx";
import { useCountUp, useRowMoves, useStill } from "#src/components/venue-hooks.ts";
import type { RankingRow } from "#src/lib/big-screen.ts";
import { isolate, type Translate } from "#src/lib/language.ts";
import type { Board, Mark, Moment } from "#src/lib/screen-board.ts";
import { lettersOf } from "#src/lib/text-length.ts";
import styles from "#src/components/board.module.css";
import stage from "#src/components/venue.module.css";

/** A player's points: the number the hall reads, and the whole phrase for a screen reader. */
function Score({
  value,
  terms,
  language,
  t,
}: Readonly<{ value: number; terms: EventTerms; language: Language; t: Translate }>) {
  const shown = useCountUp(value, useStill());
  return (
    <span className={styles.score}>
      <span aria-hidden="true">{formatNumber(shown, language)}</span>
      <span className={stage.said}>
        {t("screen.score", {
          score: formatNumber(value, language),
          currency: termFor(terms.currency, language, value),
        })}
      </span>
    </span>
  );
}

/** Up or down beside a row that moved a moment ago. Its room is always there, so the points never shift. */
function Change({ mark }: Readonly<{ mark: Mark | undefined }>) {
  const look = mark === undefined ? "" : mark === "up" ? styles.up : styles.down;
  return <span className={`${styles.change} ${look}`} aria-hidden="true" />;
}

/** How long the scene shows the order the hall last saw before the rows move to the new one. */
const ENTRANCE_MS = 900;

/**
 * The board to draw. A scene that comes back opens with the order it left, then the rows move to the newest one: the hall
 * sees who passed whom while the other scenes were up.
 */
function useEntrance(board: Board, memory: RefObject<Board | null>, still: boolean): Board {
  const [before, setBefore] = useState(() => (still ? null : memory.current));
  useEffect(() => {
    const timer = setTimeout(() => setBefore(null), ENTRANCE_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    memory.current = board;
  }, [memory, board]);
  return before ?? board;
}

/** From this length on a name takes two lines on a card, and its picture gives it some room. */
const LONG_NAME = 17;

/**
 * The ranking scene (T-504, FR-632, CP1): ten players, always all of them. The list is in the order of the places, and
 * each row is its player's: after an answer rows pass each other to their new places and the points count up. An event
 * that shows places only sends no points, and then there are none here (FR-1832).
 */
export function RankingScene({
  board,
  memory,
  names,
  terms,
  language,
  t,
}: Readonly<{
  board: Board;
  /** The ranking this scene showed last, kept above it. */
  memory: RefObject<Board | null>;
  names: NameDisplay;
  terms: EventTerms;
  language: Language;
  t: Translate;
}>) {
  const list = useRef<HTMLOListElement>(null);
  const still = useStill();
  const shown = useEntrance(board, memory, still);
  const rows = shown.rows.slice(0, 10);
  useRowMoves(list, shown.rows, still);
  return (
    <ol ref={list} className={`${styles.board} ${rows.length <= 3 ? styles.few : ""}`}>
      {rows.map((row, index) => (
        <Slot
          key={row.username || row.place}
          id={row.username}
          index={index}
          className={lettersOf(calledName(row, names)) > LONG_NAME ? styles.long : undefined}
        >
          <Place place={row.place} card={index < 3} language={language} />
          <Portrait place={index < 3 ? row.place : 0} player={row} framed={index < 3} />
          <RowWords name={<PlayerName player={row} names={names} />}>
            <Change mark={shown.marks[row.username]?.mark} />
            {row.score === null ? null : (
              <Score value={row.score} terms={terms} language={language} t={t} />
            )}
          </RowWords>
        </Slot>
      ))}
    </ol>
  );
}

const MOMENT_KEYS = {
  leads: "venue.leads",
  top: "venue.top",
  climb: "venue.climb",
} as const satisfies Record<Moment["kind"], MessageKey>;

/** The player a moment is about, as the ranking names them now. */
const playerOf = (board: Board): RankingRow | undefined =>
  board.rows.find((row) => row.username === board.moment?.username);

/** Stands in a text for the number that is drawn larger than its words; no text and no name can hold it. */
const NUMBER = "\u0000";

/** How many quests were finished in the last ten minutes, with the number large in the sentence. */
function Recent({
  count,
  terms,
  language,
  t,
}: Readonly<{ count: number; terms: EventTerms; language: Language; t: Translate }>) {
  const quests = termFor(terms.quest, language, count);
  const [before, after] = t("venue.recent", { count: NUMBER, quests }).split(NUMBER);
  const number = formatNumber(count, language);
  return (
    <WholeText text={`${before}${number}${number}${after}`} sentence>
      {before}
      <b className={stage.lineNumber}>{number}</b>
      {after}
    </WholeText>
  );
}

/**
 * The live line under the ranking: the newest change the ranking already shows, or, when it is quiet, how many were
 * finished in the last ten minutes. It never says what a person just finished: that would tell a hall where someone is
 * standing (ADR-855).
 */
export function LiveLine({
  board,
  names,
  recent,
  ...words
}: Readonly<{
  board: Board;
  names: NameDisplay;
  recent: number | null;
  terms: EventTerms;
  language: Language;
  t: Translate;
}>) {
  const { moment } = board;
  const player = playerOf(board);
  if (moment !== null && player !== undefined) {
    const name = isolate(calledName(player, names));
    const place = formatNumber(moment.place, words.language);
    return (
      <FootLine
        key={`${moment.kind}:${moment.username}:${moment.since}`}
        picture={
          <span className={styles.inLine}>
            <Portrait place={moment.kind === "leads" ? 1 : 0} player={player} />
          </span>
        }
      >
        <WholeText text={words.t(MOMENT_KEYS[moment.kind], { name, place })} sentence />
      </FootLine>
    );
  }
  return recent === null || recent === 0 ? null : (
    <FootLine key="recent" picture={<Picture name="lantern-lit" className={stage.linePicture} />}>
      <Recent count={recent} {...words} />
    </FootLine>
  );
}
