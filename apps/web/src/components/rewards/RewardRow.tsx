"use client";

import { formatNumber, termFor, type Language } from "@questify/shared";
import { useHold } from "#src/components/HeldNotice.tsx";
import { PresentedBy } from "#src/components/rewards/PresentedBy.tsx";
import { RewardPicture } from "#src/components/rewards/RewardPicture.tsx";
import styles from "#src/components/rewards/rewards.module.css";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import { CURRENCY_ART } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import type { Standing, Taken } from "#src/lib/reward-shelf.ts";
import { rewardNameIn, type RewardView } from "#src/lib/rewards.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** Beside its name, when Questify has hidden it; under its name, who presents it. */
function Marks({ language, reward }: Readonly<{ language: Language; reward: RewardView }>) {
  const t = useTranslator(language);
  const held = useHold("reward", reward.id) !== undefined;
  return (
    <>
      {held ? <Badge tone="danger">{t("liveOps.unpublished")}</Badge> : null}
      <PresentedBy language={language} kind="reward" targetId={reward.id} />
    </>
  );
}

/** How many are left: a plain number while there are enough, else the row's one chip, red for none, amber for a few. */
function Left({
  language,
  reward: { kind, stockLeft },
  standing,
}: Readonly<{ language: Language; reward: RewardView; standing: Standing }>) {
  const t = useTranslator(language);
  const left = t("office.leftCount", { count: formatNumber(Math.max(0, stockLeft), language) });
  switch (standing) {
    case "none":
      return (
        <Badge tone="danger">{t(kind === "digital" ? "office.noCodes" : "office.noStock")}</Badge>
      );
    case "out":
      return <Badge tone="danger">{left}</Badge>;
    case "low":
      return <Badge tone="warning">{left}</Badge>;
    case "fine":
      return left;
  }
}

/** Where the pieces are that players took: at the desk for somebody, or with somebody. Nothing before the first one. */
function Gone({
  language,
  units,
  taken,
}: Readonly<{ language: Language; units: number; taken: Taken | undefined }>) {
  const t = useTranslator(language);
  const count = (value: number) => ({ count: formatNumber(value, language) });
  if (taken === undefined) {
    return units === 0 ? null : <span>{t("rewards.redeemed", count(units))}</span>;
  }
  return (
    <span className={styles.pair}>
      <span>{t("office.reservedCount", count(taken.reserved))}</span>
      <span>{t("office.collectedCount", count(taken.collected))}</span>
    </span>
  );
}

/** What it costs, how many are left and where the others are: the same columns in every row, on a phone two and two. */
function Numbers({
  language,
  reward,
  standing,
  taken,
  room,
}: Readonly<{
  language: Language;
  reward: RewardView;
  standing: Standing;
  taken: Taken | undefined;
  room: boolean;
}>) {
  const t = useTranslator(language);
  const { currency } = useEventTerms();
  const price = formatNumber(reward.price, language);
  return (
    <span className={styles.numbers} data-room={room ? "" : undefined}>
      <span className={styles.pair}>
        <span className={styles.price}>
          <img src={WEB_ART[CURRENCY_ART[currency.icon]]} alt="" width={20} height={20} />
          <span aria-hidden="true">{price}</span>
          <ScreenReaderOnly>
            {t("rewards.priceShort", { points: price, currency: termFor(currency, language) })}
          </ScreenReaderOnly>
        </span>
        <span className={styles.left}>
          <Left language={language} reward={reward} standing={standing} />
        </span>
      </span>
      <Gone language={language} units={reward.unitsOut} taken={taken} />
    </span>
  );
}

/** The next step of a reward that runs out: more codes, or more of it in the stock table. */
function Refill({
  language,
  reward,
  open,
}: Readonly<{ language: Language; reward: RewardView; open: () => void }>) {
  const t = useTranslator(language);
  const label = t(reward.kind === "digital" ? "rewards.codes.add" : "studio.do.restock");
  return (
    <span className={styles.refill}>
      <Button
        changes
        size="sm"
        aria-label={t("liveOps.rowAction", { action: label, name: rewardNameIn(reward, language) })}
        onClick={open}
      >
        {label}
      </Button>
    </span>
  );
}

/**
 * One reward on the shelf: the picture players see, its price, what is left, reserved and collected. Pressing it opens its
 * form; one that runs out says so in its number and has the way to more. Its labels in the shop (New, Limited) stand in
 * its form.
 */
export function RewardRow({
  language,
  reward,
  standing,
  taken,
  room = false,
  href,
  refill,
  menu,
}: Readonly<{
  language: Language;
  reward: RewardView;
  standing: Standing;
  /** Left out while nobody can have taken any, or nobody knows what became of them. */
  taken: Taken | undefined;
  /** No row of its list has a button, and the rows of the list over it do: the numbers of both stand under each other. */
  room?: boolean;
  /** Opens its form; left out once nothing in the shop can change. */
  href: string | undefined;
  /** Opens the form in which more of it is added; left out likewise. */
  refill: (() => void) | undefined;
  menu: MenuItems;
}>) {
  return (
    <ListRow
      language={language}
      picture={<RewardPicture reward={reward} size={56} />}
      title={rewardNameIn(reward, language)}
      href={href}
      state={<Marks language={language} reward={reward} />}
      facts={[
        <Numbers
          key="numbers"
          language={language}
          reward={reward}
          standing={standing}
          taken={taken}
          room={room}
        />,
      ]}
      action={
        standing === "fine" || refill === undefined ? undefined : (
          <Refill language={language} reward={reward} open={refill} />
        )
      }
      menu={menu}
    />
  );
}
