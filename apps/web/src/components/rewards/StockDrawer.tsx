"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useId } from "react";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { movedOn } from "#src/components/organizer/use-checked.ts";
import { RewardPicture } from "#src/components/rewards/RewardPicture.tsx";
import styles from "#src/components/rewards/rewards.module.css";
import { useStock, type Stock } from "#src/components/rewards/use-stock.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { STOCK_MOST } from "#src/lib/reward-form.ts";
import { rewardNameIn, type RewardView } from "#src/lib/rewards.ts";
import { Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

/** One reward: its picture and name, how many are out, and how many there are in all. */
function StockLine({
  language,
  stock,
  line: { reward, typed, wrong },
}: Readonly<{ language: Language; stock: Stock; line: Stock["lines"][number] }>) {
  const t = useTranslator(language);
  const id = useId();
  const number = (value: number) => formatNumber(value, language);
  return (
    <li className={styles.stockRow}>
      <RewardPicture reward={reward} size={44} />
      <label className={styles.stockName} htmlFor={id}>
        <strong>{rewardNameIn(reward, language)}</strong>
        {reward.unitsOut > 0 ? (
          <small>{t("rewards.redeemed", { count: number(reward.unitsOut) })}</small>
        ) : null}
      </label>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={typed ?? String(reward.stock)}
        disabled={stock.busy}
        {...(wrong ? { "aria-invalid": true, "aria-describedby": `${id}-wrong` } : {})}
        onFocus={({ currentTarget }) => currentTarget.select()}
        onBlur={(blur) => {
          if (movedOn(blur)) {
            stock.leave(reward.id);
          }
        }}
        onChange={({ target }) => stock.type(reward.id, target.value)}
      />
      {wrong ? (
        <p id={`${id}-wrong`} role="alert" className={styles.stockError}>
          {t("office.between", {
            min: number(Math.max(0, reward.unitsOut)),
            max: number(STOCK_MOST),
          })}
        </p>
      ) : null}
    </li>
  );
}

/** How many there are of everything on the shelf, in one table with one button (OD-24). */
export function StockDrawer({
  language,
  api,
  rewards,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  rewards: readonly RewardView[];
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const stock = useStock(language, api, rewards, done);
  const send = async (sheet: HTMLFormElement) => {
    if (!(await stock.save())) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("rewards.stock")}
      action={t("studio.save.save")}
      busy={stock.busy}
      unsaved={stock.dirty}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <ul className={styles.stock}>
        {stock.lines.map((line) => (
          <StockLine key={line.reward.id} language={language} stock={stock} line={line} />
        ))}
      </ul>
    </FormDrawer>
  );
}
