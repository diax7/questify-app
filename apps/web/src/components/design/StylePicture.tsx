import { ACCENTS, DEFAULT_THEME, type AccentKey, type EventStyle } from "@questify/shared";
import type { CSSProperties, ReactNode } from "react";
import styles from "#src/components/design/design.module.css";
import { LookPicture } from "#src/components/design/LookPicture.tsx";
import { CURRENCY_ART } from "#src/lib/art-meaning.ts";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import { pageOf, type StylePage } from "#src/lib/style-page.ts";

/** The colour of the event's buttons: one from the list, or Questify's own. */
export const accentHex = (accent: AccentKey | null): string =>
  accent === null ? DEFAULT_THEME.colors.primaryAction : ACCENTS[accent].hex;

const PLAYERS = ["avatar-fox", "avatar-falcon", "avatar-camel", "avatar-owl"] as const;
const PRIZES = ["reward-coffee", "reward-merch", "reward-gift", "reward-ticket"] as const;

const painted = (names: readonly WebArtName[]): ReactNode =>
  names.map((name) => (
    <span key={name}>
      <img src={WEB_ART[name]} alt="" width={24} height={24} />
    </span>
  ));

/** The pages, small: enough of each to be known by its shape. */
const PAGES: Readonly<Record<StylePage, ReactNode>> = {
  town: (
    <>
      <img className={styles.town} src={WEB_ART["town-night"]} alt="" width={96} height={60} />
      <span className={styles.next} />
    </>
  ),
  podium: <span className={styles.steps}>{painted(PLAYERS.slice(0, 3))}</span>,
  shop: <span className={styles.shelf}>{painted(PRIZES)}</span>,
  places: <span className={styles.places}>{painted(PLAYERS)}</span>,
};

/**
 * A style as a small phone with the page that shows it best, in its colour, and beside the phone its coin in the light its
 * celebration gives.
 */
export function StylePicture({ style }: Readonly<{ style: EventStyle }>) {
  return (
    <span
      className={styles.scene}
      style={{ "--accent": accentHex(style.accent) } as CSSProperties}
      aria-hidden="true"
    >
      <span className={styles.mini}>{PAGES[pageOf(style)]}</span>
      <span className={styles.coin}>
        <LookPicture look={style.celebration} />
        <img src={WEB_ART[CURRENCY_ART[style.icon]]} alt="" width={32} height={32} />
      </span>
    </span>
  );
}
