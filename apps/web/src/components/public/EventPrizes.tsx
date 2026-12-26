import {
  formatNumber,
  publicPicturePath,
  type Language,
  type PublicPrize,
  type PublicReward,
} from "@questify/shared";
import styles from "#src/components/public/invitation.module.css";
import { CURRENCY_ART } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import type { Invitation } from "#src/lib/event-card.ts";
import { translatorFor } from "#src/lib/language.ts";
import { isShortPodium, nameIn, PODIUM, prizeArt } from "#src/lib/podium.ts";
import { smallArt } from "#src/lib/site-pictures.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Section } from "#src/ui/Section.tsx";

/** Which places a prize goes to: "Rank 1", "Ranks 4 to 10". */
function Places({ prize, language }: Readonly<{ prize: PublicPrize; language: Language }>) {
  const t = translatorFor(language);
  return (
    <span className={styles.places}>
      {prize.rankFrom === prize.rankTo
        ? t("prizes.rankOne", { rank: prize.rankFrom })
        : t("prizes.rankRange", { from: prize.rankFrom, to: prize.rankTo })}
    </span>
  );
}

const PrizeName = ({ prize, language }: Readonly<{ prize: PublicPrize; language: Language }>) => (
  <strong dir="auto">{nameIn(prize.name, language)}</strong>
);

/** What the best places of the final ranking win: the first three on a podium, the others in a list under it. */
export function RankPrizes({
  prizes,
  language,
}: Readonly<{ prizes: readonly PublicPrize[]; language: Language }>) {
  if (prizes.length === 0) return null;
  const best = prizes.slice(0, PODIUM);
  const others = prizes.slice(PODIUM);
  return (
    <div className={styles.prizes}>
      <Section look="section" title={translatorFor(language)("prizes.title")}>
        <ol
          className={styles.podium}
          data-places={best.length}
          data-short={isShortPodium(prizes, language)}
        >
          {best.map((prize) => (
            <li key={prize.rankFrom} className={styles.place}>
              <ArtImage
                className={styles.medal}
                src={WEB_ART[prizeArt(prize)]}
                width={64}
                height={87}
              />
              <Places prize={prize} language={language} />
              <PrizeName prize={prize} language={language} />
            </li>
          ))}
        </ol>
        {others.length === 0 ? null : (
          <ul className={styles.morePrizes}>
            {others.map((prize) => (
              <li key={prize.rankFrom}>
                <PrizeName prize={prize} language={language} />
                <Places prize={prize} language={language} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

/** A reward of the shop: its photo, its name and what it costs in the event's own coin. */
function Reward({
  code,
  reward,
  coin,
  language,
}: Readonly<{ code: string; reward: PublicReward; coin: string; language: Language }>) {
  const t = translatorFor(language);
  const picture = reward.image
    ? publicPicturePath(code, `prize-${reward.id}`, "small")
    : WEB_ART["reward-gift"];
  return (
    <li className={styles.reward}>
      <ArtImage
        className={reward.image ? styles.rewardPhoto : `${styles.rewardPhoto} ${styles.drawn}`}
        src={picture}
        width={320}
        height={240}
        loading="lazy"
        decoding="async"
      />
      <span className={styles.rewardName} dir="auto">
        {nameIn(reward.name, language)}
      </span>
      <span
        className={styles.price}
        role="img"
        aria-label={t("quests.pointsShort", { points: reward.price })}
      >
        <ArtImage src={coin} width={22} height={22} loading="lazy" />
        {formatNumber(reward.price, language)}
      </span>
    </li>
  );
}

/** The points everyone begins with, once they have joined. */
const Welcome = ({
  points,
  coin,
  language,
}: Readonly<{ points: number; coin: string; language: Language }>) => (
  <p className={styles.welcome}>
    <ArtImage src={coin} width={28} height={28} loading="lazy" />
    <strong>{formatNumber(points, language)}</strong>
    {translatorFor(language)("visit.welcome")}
  </p>
);

/** What points buy: the shop's first rewards with their prices, and the points a guest starts with. */
export function PointsShop({
  code,
  invitation: { rewards, welcomePoints, currency },
  language,
}: Readonly<{ code: string; invitation: Invitation; language: Language }>) {
  const coin = smallArt(CURRENCY_ART[currency.icon]);
  const welcome =
    welcomePoints === null ? null : (
      <Welcome points={welcomePoints} coin={coin} language={language} />
    );
  if (rewards.length === 0) {
    return welcome === null ? null : <div className={styles.shop}>{welcome}</div>;
  }
  return (
    <div className={styles.shop}>
      <Section
        look="section"
        title={translatorFor(language)("visit.spend")}
        {...(welcome === null ? {} : { actions: welcome })}
      >
        <ul className={styles.rewards}>
          {rewards.map((reward) => (
            <Reward key={reward.id} code={code} reward={reward} coin={coin} language={language} />
          ))}
        </ul>
      </Section>
    </div>
  );
}
