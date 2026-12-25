import type { MemberAnnouncement, MemberMaps, MemberSession } from "@questify/shared";
import type { HeldPrizes } from "#src/event/held-prizes.ts";
import { perEvent } from "#src/event/per-event.ts";
import type { WallPhoto } from "#src/event/photo-wall-api.ts";

/** What stands around an event's Home and has an answer of its own. */
export type Around = Readonly<{
  held: HeldPrizes | null;
  /** Null until they have been read, for a door that is only shown when something stands behind it. */
  sessions: readonly MemberSession[] | null;
  maps: MemberMaps | null;
  news: readonly MemberAnnouncement[];
  photos: readonly WallPhoto[];
}>;

/** The last answers of each event, so Home stands complete at a second look; forgotten at sign-out. */
export const {
  note: noteAround,
  asks: askAround,
  of: aroundOf,
  use: useKnownAround,
  empty: emptyAround,
} = perEvent<Around>();
