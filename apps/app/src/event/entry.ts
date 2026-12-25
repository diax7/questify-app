import type { ReactNode } from "react";
import type { Paid } from "#src/event/award.ts";
import type { Refused } from "#src/event/outcome-text.ts";
import type { Quest } from "#src/event/quests-api.ts";

/** What goes with a paying answer. */
export type PaidWith = Readonly<{
  /** Stands under the wins on the seal, such as what everybody voted. */
  under?: ReactNode;
  /** The entry has something to show first, such as the last right answer; it calls `onSeen` when that has been seen. */
  hold?: boolean;
}>;

/**
 * What the place where one kind of quest is played gets, and all it says. It never shows a result itself: a paying answer
 * goes to its host at once, so nothing is lost when a person leaves, and the seal shows it (ADR-845).
 */
export type EntryProps = Readonly<{
  quest: Quest;
  /** Of the event, for deadlines. */
  timeZone: string;
  /** The server paid, or will once the event's team has looked. */
  onPaid: (answer: Paid, more?: PaidWith) => void;
  onSeen: () => void;
  /** Nothing was paid. The entry says why itself, where the person was; the list behind may be out of date now. */
  onRefused: (answer: Refused) => void;
  /** It needs the room of the whole page now, for a question with a clock or a code to hold up; false gives it back. */
  onPlay: (playing: boolean) => void;
}>;
