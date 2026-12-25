import type { ReactNode } from "react";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Guide, poseOf } from "#src/ui/Guide.tsx";
import { given } from "#src/ui/given.ts";
import styles from "#src/ui/state.module.css";

/** The picture of a state: larger where the state is the whole page. The fennec among them is alive. */
function Picture({ art, side }: Readonly<{ art: WebArtName; side: number }>) {
  const pose = poseOf(art);
  if (pose !== null) return <Guide pose={pose} side={side} className={styles.picture} />;
  return <ArtImage className={styles.picture} src={WEB_ART[art]} width={side} height={side} />;
}

/** The state's own words: its title, and under it the one fact the person needs. */
function Words({
  title,
  fact,
  page,
  tab,
  said,
}: Readonly<{
  title: ReactNode;
  fact: ReactNode;
  page: boolean;
  tab: string | undefined;
  said: "alert" | "status" | undefined;
}>) {
  const heading = page ? (
    <h1 className={styles.title} tabIndex={-1} data-tab={tab}>
      {title}
    </h1>
  ) : (
    <p className={styles.title}>{title}</p>
  );
  return (
    <div className={styles.words}>
      {said === undefined ? heading : <div role={said}>{heading}</div>}
      {given(fact) ? <p className={styles.fact}>{fact}</p> : null}
    </div>
  );
}

/**
 * Every state that is not the content: nothing here yet, no match, closed, waiting, gone, failed. A picture, a short
 * title and at most two actions, the same on every page and named like the app's own piece (R21, ADR-844). It never
 * explains (ADR-370): `fact` is something the person needs, such as when a page opens.
 *
 * `section` sits under a page's header or inside a part; `page` stands alone and its title is the page's heading.
 */
export function StateView({
  art,
  title,
  fact,
  action,
  second,
  size,
  alert,
  tab,
  said,
}: Readonly<{
  art?: WebArtName | undefined;
  title: ReactNode;
  fact?: ReactNode;
  action?: ReactNode;
  second?: ReactNode;
  size?: "page" | "section";
  /** For something that went wrong while the page was open: read out at once. */
  alert?: boolean;
  /** What the browser's tab says when it is not the title, as in `PageHeader`: the page's own name. */
  tab?: string;
  /** The title is news, read out at once. It stands around the heading: inside, it would take the heading's name away. */
  said?: "alert" | "status";
}>) {
  const page = size === "page";
  return (
    <div
      className={page ? `${styles.state} ${styles.page}` : styles.state}
      role={alert === true ? "alert" : undefined}
    >
      {art === undefined ? null : <Picture art={art} side={page ? 176 : 128} />}
      <Words title={title} fact={fact} page={page} tab={tab} said={said} />
      {given(action) || given(second) ? (
        <div className={styles.actions}>
          {action}
          {second}
        </div>
      ) : null}
    </div>
  );
}
