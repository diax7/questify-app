import { formatNumber, type Language, type NameDisplay } from "@questify/shared";
import type { CSSProperties } from "react";
import {
  PlayerName,
  Portrait,
  calledName,
  type ScreenPlayer,
} from "#src/components/BigScreenParts.tsx";
import { Picture, scriptOf, sized } from "#src/components/VenueStage.tsx";
import type { FinaleWinner } from "#src/lib/big-screen.ts";
import type { Translate } from "#src/lib/language.ts";
import type { RevealView } from "#src/lib/screen-reveal.ts";
import board from "#src/components/board.module.css";
import styles from "#src/components/scenes.module.css";

/** A winner as the board draws one; a deleted account keeps its place without a name. */
const playerOf = (winner: FinaleWinner, t: Translate): ScreenPlayer => ({
  username: winner.username ?? t("player.deleted"),
  fullName: winner.fullName,
  avatar: winner.avatar,
  frame: winner.frame,
});

/** The same scattered numbers from 0 to 1 every time, so the server and the page draw the same paper. */
const scatter = (index: number, by: number): number =>
  Math.abs(Math.sin((index + 1) * by) * 1e4) % 1;

/** The paper that falls once around the first: each piece has its own column, turn and moment. */
const CONFETTI = Array.from(
  { length: 44 },
  (_, index) =>
    ({
      "--x": Math.round(scatter(index, 12.9898) * 1000) / 10,
      "--turn": `${Math.round(scatter(index, 78.233) * 360)}deg`,
      "--wait": `${Math.round(scatter(index, 37.719) * 1500)}ms`,
    }) as CSSProperties,
);

/** The first, alone on the screen under the lit town: the crowned guide, the picture with its medal, and the name. */
function First({
  winner,
  names,
  t,
}: Readonly<{ winner: FinaleWinner; names: NameDisplay; t: Translate }>) {
  const player = playerOf(winner, t);
  const name = calledName(player, names);
  return (
    <div className={styles.first}>
      <div className={styles.confetti} aria-hidden="true">
        {CONFETTI.map((piece, index) => (
          <i key={index} style={piece} />
        ))}
      </div>
      <div className={styles.firstPictures}>
        <Picture name="guide-crown" className={styles.crowned} />
        <span className={board.first}>
          <Portrait place={1} player={player} framed />
        </span>
      </div>
      <p className={`${styles.firstName} ${scriptOf(name)}`} style={sized(name)} dir="auto">
        {name}
      </p>
    </div>
  );
}

/** Where a winner stands: the first across the whole width, two medals beside the gate, the others in one list. */
const PLACES = [board.champion, board.medalist, board.medalist] as const;

/** One place of the final board: its number, then the player, or a lantern that is out until their turn. */
function Winner({
  winner,
  index,
  waits,
  names,
  language,
  t,
}: Readonly<{
  winner: FinaleWinner;
  index: number;
  waits: boolean;
  names: NameDisplay;
  language: Language;
  t: Translate;
}>) {
  const player = playerOf(winner, t);
  const look = `${PLACES[index] ?? board.runner} ${waits ? board.waiting : board.revealed}`;
  return (
    <li className={board.winner} data-key={winner.place} style={{ "--i": index } as CSSProperties}>
      <div className={look}>
        <span className={board.number}>{formatNumber(winner.place, language)}</span>
        {waits ? (
          <Picture name="lantern-unlit" className={board.waits} />
        ) : (
          <>
            <Portrait place={index < 3 ? winner.place : 0} player={player} framed={index < 3} />
            <PlayerName player={player} names={names} />
            {index === 0 ? <Picture name="guide-crown" className={board.crowned} /> : null}
          </>
        )}
      </div>
    </li>
  );
}

/**
 * The winners in the order of their places, without a score (FR-254, ADR-855). They arrive from the last place up, and a
 * place that waits shows its number and a lantern that is out; the first has the whole screen for a moment. Then the
 * board stays up as a celebration before the lit gate: the first across the whole width, silver and bronze on one side of
 * the gate and the others on the other side; on an upright screen one under the other.
 */
export function WinnersScene({
  winners,
  names,
  view,
  language,
  t,
}: Readonly<{
  winners: readonly FinaleWinner[];
  names: NameDisplay;
  view: RevealView;
  language: Language;
  t: Translate;
}>) {
  const [first] = winners;
  if (view.alone && first !== undefined) {
    return <First winner={first} names={names} t={t} />;
  }
  const others = Math.max(0, winners.length - 3);
  return (
    <ol
      className={`${board.winners} ${others === 0 ? board.podium : ""}`}
      style={{ "--others": others } as CSSProperties}
    >
      {winners.map((winner, index) => (
        <Winner
          key={index}
          winner={winner}
          index={index}
          waits={index < winners.length - view.shown}
          names={names}
          language={language}
          t={t}
        />
      ))}
    </ol>
  );
}
