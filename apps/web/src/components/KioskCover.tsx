import { formatNumber, termFor, type EventTerms, type Language } from "@questify/shared";
import { Face } from "#src/components/BigScreenParts.tsx";
import { Picture, Saying, WholeText } from "#src/components/VenueStage.tsx";
import type { KioskCover as Cover, KioskPlayer, KioskPlayerCard } from "#src/lib/kiosk.ts";
import type { Translate } from "#src/lib/language.ts";
import { coinPicture } from "#src/lib/venue-art.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import styles from "#src/components/device.module.css";
import stage from "#src/components/venue.module.css";

type Words = Readonly<{ terms: EventTerms; language: Language; t: Translate }>;

/** Who the card is for. The kiosk only ever learns the username. */
function Who({ player, done }: Readonly<{ player: KioskPlayer | null; done: boolean }>) {
  if (player === null) {
    return done ? <Picture name="check" className={styles.check} /> : null;
  }
  return (
    <>
      <div className={styles.face}>
        <Face player={player} framed />
        {done ? <Picture name="check" className={styles.badge} /> : null}
      </div>
      <p className={styles.name}>
        <WholeText text={`@${player.username}`} />
      </p>
    </>
  );
}

/** What a player just earned: the number and the coin for the queue, the whole phrase for a screen reader. */
function Won({
  points,
  boosted,
  terms,
  language,
  t,
}: Words & Readonly<{ points: number; boosted: boolean }>) {
  const number = formatNumber(points, language);
  return (
    <>
      <p className={styles.won} aria-hidden="true" dir="ltr">
        <span>+{number}</span>
        <ArtImage
          className={styles.wonCoin}
          src={coinPicture(terms.currency.icon)}
          draggable={false}
        />
        {boosted ? <span className={styles.twice}>{t("kiosk.boosted")}</span> : null}
      </p>
      <p className={stage.said}>
        {t("questsTab.completed", {
          points: number,
          currency: termFor(terms.currency, language, points),
        })}
        {boosted ? ` ${t("kiosk.boosted")}` : null}
      </p>
    </>
  );
}

function PlayerCard({ card, ...words }: Words & Readonly<{ card: KioskPlayerCard }>) {
  const paid = card.kind === "paid";
  return (
    <div className={styles.scan}>
      {paid ? <span className={styles.shine} /> : null}
      <div className={styles.scanned}>
        <Who player={card.player} done={!paid} />
        {paid ? (
          <Won points={card.points} boosted={card.boosted} {...words} />
        ) : (
          <p className={styles.already}>{words.t("kiosk.already")}</p>
        )}
      </div>
      {paid ? <Picture name="guide-cheer" className={styles.cheer} /> : null}
    </div>
  );
}

/**
 * What stands over the whole kiosk for a moment: pine with the points when a player was paid, the night with a picture
 * and one sentence for everything else. It is one element for the life of the page, so a screen reader hears each card.
 * `turn` goes up with every card, so a second one in a row arrives as the first did.
 */
export function KioskCover({
  cover,
  turn,
  ...words
}: Words & Readonly<{ cover: Cover | null; turn: number }>) {
  const paid = cover?.kind === "player" && cover.card.kind === "paid";
  const shown = `${styles.cover} ${paid ? styles.paid : ""}`;
  return (
    <div className={cover === null ? stage.said : shown} role="status" aria-live="assertive">
      {cover === null ? null : cover.kind === "player" ? (
        <PlayerCard key={turn} card={cover.card} {...words} />
      ) : (
        <Saying
          key={turn}
          picture={cover.picture}
          more={cover.next && <p className={styles.next}>{words.t(cover.next)}</p>}
        >
          {words.t(cover.key)}
        </Saying>
      )}
    </div>
  );
}
