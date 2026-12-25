import { ARRIVAL_WORDS } from "./arrival";
import { CONSOLE_WORDS } from "./console";
import { DESIGN_WORDS } from "./design";
import { EDITOR_WORDS } from "./editors";
import { EVENT_WORDS } from "./event";
import { LIVE_OPS_WORDS } from "./live-ops";
import { OFFICE_WORDS } from "./office";
import { OPERATOR_WORDS } from "./operator";
import { ORGANIZER_WORDS } from "./organizer";
import { PLACES_WORDS } from "./places";
import { PLAY_AREA_WORDS } from "./play";
import { PLAYER_WORDS } from "./player";
import { PROGRAM_WORDS } from "./program";
import { PUBLIC_WORDS } from "./public";
import { SOUK_WORDS } from "./souk";
import { VENUE_WORDS } from "./venue";

/**
 * The words of each part of the product, one file a part, so two people can write at once (ADR-844). `app.ts` and `pages.ts`
 * each take the files of their own side one by one: whoever read this list would carry all of them.
 */
export const AREAS = {
  arrival: ARRIVAL_WORDS,
  console: CONSOLE_WORDS,
  design: DESIGN_WORDS,
  editors: EDITOR_WORDS,
  event: EVENT_WORDS,
  liveOps: LIVE_OPS_WORDS,
  office: OFFICE_WORDS,
  operator: OPERATOR_WORDS,
  organizer: ORGANIZER_WORDS,
  places: PLACES_WORDS,
  play: PLAY_AREA_WORDS,
  player: PLAYER_WORDS,
  program: PROGRAM_WORDS,
  public: PUBLIC_WORDS,
  souk: SOUK_WORDS,
  venue: VENUE_WORDS,
} as const;

/** The first part of every key a file may hold; a key therefore belongs to one file only. */
export const AREA_PREFIX: Readonly<Record<keyof typeof AREAS, string>> = {
  arrival: "arrival",
  console: "hq",
  design: "design",
  editors: "editors",
  event: "town",
  liveOps: "liveOps",
  office: "office",
  operator: "crew",
  organizer: "studio",
  places: "places",
  play: "moment",
  player: "me",
  program: "program",
  public: "visit",
  souk: "souk",
  venue: "venue",
};
