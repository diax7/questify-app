import type { MemberSponsor } from "@questify/shared";
import type { StageView } from "#src/trail/stage-state.ts";
import type { StopView } from "#src/trail/stop-state.ts";

/** What each further line takes at the phone's normal text size, with the air above it. */
const LINE = 22;
const SPONSOR = 36;
const TITLE = 24;
/** The words "Every lantern is lit" and the way on from there, which stays clear of the Scan button. */
const WAY = 72;

/** The least room a card leaves for its words, on the narrowest column. */
const NARROW = 138;
/** How wide a letter of a title is on average, so its lines can be told before it is drawn. */
const LETTER = 8.9;

type Told = Pick<StopView, "title" | "mark" | "points">;

/** More room for a stop that names its sponsor. The card of the next one also gives a long title and its fact a line. */
export function roomOfStop(view: Told, sponsor: MemberSponsor | undefined, next: boolean): number {
  const named = sponsor === undefined ? 0 : SPONSOR;
  if (!next) return named;
  const long = view.title.length * LETTER > NARROW * 1.85 ? TITLE : 0;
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
