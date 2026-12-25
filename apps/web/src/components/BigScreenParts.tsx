import { formatNumber, shownName, type Language, type NameDisplay } from "@questify/shared";
import type { CSSProperties, ReactNode } from "react";
import { WholeText } from "#src/components/VenueStage.tsx";
import { medalPicture } from "#src/lib/venue-art.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Avatar } from "#src/ui/Avatar.tsx";
import styles from "#src/components/board.module.css";
import stage from "#src/components/venue.module.css";

/** A player as a venue screen draws one: the username is always there, the full name only where the event shows it. */
export type ScreenPlayer = Readonly<{
  username: string;
  fullName: string | null;
  avatar: string;
  frame: string | null;
}>;

/**
 * The character a player wears, as large as its place (`--face`). It stands on the screen's own ground, and in the round
 * of its frame where the place is large enough for one (`framed`): a frame leaves the character 60 % of the height.
 */
export function Face({
  player,
  framed = false,
}: Readonly<{ player: Omit<ScreenPlayer, "fullName">; framed?: boolean }>) {
  return (
    <Avatar
      name={player.avatar}
      username={player.username}
      frame={framed ? player.frame : null}
      size="var(--face)"
      free
    />
  );
}

/** A player's face with the medal of its place, for the first three. */
export function Portrait({
  place,
  ...face
}: Parameters<typeof Face>[0] & Readonly<{ place: number }>) {
  const medal = medalPicture(place);
  return (
    <span className={styles.portrait}>
      <Face {...face} />
      {medal === null ? null : <ArtImage className={styles.medal} src={medal} draggable={false} />}
    </span>
  );
}

/** A player's name in one word for a sentence: the full name where the event shows it, else the username. */
export const calledName = (player: ScreenPlayer, names: NameDisplay): string =>
  shownName(player.fullName, names).fullName ?? player.username;

/**
 * A player's name on a big-screen board as the event names players (FR-1842): the username, the full name, or the full
 * name with the username under it. The scene sends a full name only where the event shows it on the screen and the player
 * was told so; without one the username is drawn, so a row is never empty. Neither is ever cut (`WholeText`).
 */
export function PlayerName({
  player,
  names,
}: Readonly<{ player: ScreenPlayer; names: NameDisplay }>) {
  const shown = shownName(player.fullName, names);
  const both = shown.fullName !== null && shown.showUsername;
  return (
    <span className={`${styles.who} ${both ? styles.both : ""}`}>
      <WholeText text={calledName(player, names)} className={styles.name} />
      {both ? <WholeText text={`@${player.username}`} className={styles.handle} /> : null}
    </span>
  );
}

/** A row's place in its own column. A card says it with the medal, so there the number is for a screen reader alone. */
export function Place({
  place,
  card,
  language,
}: Readonly<{ place: number; card: boolean; language: Language }>) {
  return <span className={card ? stage.said : styles.place}>{formatNumber(place, language)}</span>;
}

/**
 * What stands beside the portrait: the name, then the points in the same line on a row and under it on a card. It is one
 * shape for both, so a player who climbs onto a card keeps the points that are counting up.
 */
export function RowWords({ name, children }: Readonly<{ name: ReactNode; children?: ReactNode }>) {
  return (
    <div className={styles.lines}>
      {name}
      <div className={styles.under}>{children}</div>
    </div>
  );
}

/** One of the ten places: the first three stand on a card, the others in a row. `key` in the list is its player. */
export function Slot({
  id,
  index,
  className = "",
  children,
}: Readonly<{
  id: string;
  index: number;
  className?: string | undefined;
  children: ReactNode;
}>) {
  return (
    <li className={styles.slot} data-key={id} style={{ "--i": index } as CSSProperties}>
      <div className={`${index < 3 ? styles.card : styles.row} ${className}`}>{children}</div>
    </li>
  );
}
