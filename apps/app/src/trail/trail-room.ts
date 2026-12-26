import type { MemberSponsor } from "@questify/shared";
import type { StageView } from "#src/trail/stage-state.ts";
import type { StopView } from "#src/trail/stop-state.ts";
import { cardWords } from "#src/trail/trail-path.ts";

/** What each further line takes at the phone's normal text size, with the air above it. */
const LINE = 22;
const SPONSOR = 36;
const TITLE = 24;
/** The words "Every lantern is lit" and the way on from there, which stays clear of the Scan button. */
const WAY = 72;

/** How wide a letter of a title is on average, so its lines can be told before it is drawn. */
const LETTER = 8.9;
/** So many lines of a title have their room in every card. */
const LINES = 2;

/** How many lines a title takes: a word goes to the next one as a whole, and only one longer than a line is parted. */
function linesOf(title: string, room: number): number {
  let lines = 1;
  let filled = 0;
  for (const word of title.split(" ")) {
    const wide = word.length * LETTER;
    if (filled > 0 && filled + LETTER / 2 + wide <= room) filled += LETTER / 2 + wide;
    else {
      lines += (filled > 0 ? 1 : 0) + Math.ceil(wide / room) - 1;
      filled = wide % room || wide;
    }
  }
  return lines;
}

type Told = Pick<StopView, "title" | "mark" | "points">;

/**
 * More room for a stop that names its sponsor. The card of the next one also gives a long title and its fact a line: `card`
 * is the road's width and the phone's text size, on which that depends.
 */
export function roomOfStop(
  view: Told,
  sponsor: MemberSponsor | undefined,
  card?: Readonly<{ width: number; words: number }>,
): number {
  const named = sponsor === undefined ? 0 : SPONSOR;
  if (card === undefined) return named;
  const long = linesOf(view.title, cardWords(card.width) / card.words) > LINES ? TITLE : 0;
  const both = view.mark !== null && view.points !== null ? 28 : 0;
  return named + long + both;
}

/** More room for a sign that says when its stage starts again, what it gives, or who presents it. */
export function roomOfSign(
  view: Pick<StageView, "facts" | "shut">,
  sponsor: MemberSponsor | undefined,
  width: number,
): number {
  const banner = sponsor?.banner == null ? 0 : (width - 24) / 3 + 8;
  const shut = view.shut === null ? 0 : 8;
  return view.facts.length * LINE + (sponsor === undefined ? 0 : SPONSOR) + shut + banner;
}

/** More room at the gate once it stands open. */
export const roomOfEnd = (open: boolean): number => (open ? WAY : 0);
