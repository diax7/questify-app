import type { CurrencyIcon } from "@questify/shared";
import { AVATAR_ART, CURRENCY_ART, EARNED_CHARACTERS, frameArt } from "#src/lib/art-meaning.ts";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";

/** The pictures a venue screen picks by a key in an answer. One key is one picture, the same as in the player's app. */

/**
 * Every character and every frame a player can wear, for a screen that loads them before somebody comes: a kiosk's card
 * stands for three seconds and never waits for a picture. Together about 0.8 MB, once.
 */
export const WORN_PICTURES: readonly WebArtName[] = [
  ...Object.values(AVATAR_ART),
  ...Object.values(EARNED_CHARACTERS),
  ...Object.keys(WEB_ART)
    .map(frameArt)
    .filter((name) => name !== null),
];

/** The coin of the event's own currency. */
export const coinPicture = (icon: CurrencyIcon): string => WEB_ART[CURRENCY_ART[icon]];

/** The medal of the first three places, or null further down. */
export const medalPicture = (place: number): string | null =>
  [WEB_ART["medal-gold"], WEB_ART["medal-silver"], WEB_ART["medal-bronze"]][place - 1] ?? null;

/** What a screen that shows nothing of its quest stands behind: a pause passes, everything else is a closed gate. */
export const shutPicture = (shut: string): WebArtName =>
  shut === "paused" ? "guide-wait" : "gate-closed";
