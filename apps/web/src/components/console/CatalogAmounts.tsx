"use client";

import {
  AMOUNT_RANGES,
  XP_AMOUNTS,
  formatNumber,
  type AmountsAdmin,
  type Language,
} from "@questify/shared";
import { useEffect, useId, useRef, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/catalog.module.css";
import { Part } from "#src/components/console/Parts.tsx";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useUnchanged } from "#src/components/console/use-unchanged.ts";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import { useConfirmation, type Confirmation } from "#src/components/useConfirmation.tsx";
import { IDEA_ART, MEDAL_ART, TAB_ART } from "#src/lib/art-meaning.ts";
import type { WebArtName } from "#src/lib/art-names.ts";
import {
  AMOUNTS_API,
  amountChanges,
  amountLabel,
  amountsDraftOf,
  checkAmounts,
  readAmounts,
  revertChanges,
  revertPath,
  type AmountChange,
} from "#src/lib/console-catalog.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Amount = (typeof XP_AMOUNTS)[number];

/** What pays each of them, as the app draws it. */
export const AMOUNT_ART: Readonly<Record<Amount, WebArtName>> = {
  questXp: TAB_ART.quests,
  dailyFinishXp: IDEA_ART.dailyChallenge,
  dailyRightXp: "check",
  dailyWordXp: IDEA_ART.dailyWord,
  bronzeXp: MEDAL_ART.bronze,
  silverXp: MEDAL_ART.silver,
  goldXp: MEDAL_ART.gold,
};

/** One question that names every amount and what it becomes. */
function questionOf(
  language: Language,
  changes: readonly AmountChange[],
  asks: Pick<Confirmation, "title" | "confirmLabel" | "run">,
): Confirmation {
  const t = translatorFor(language);
  const [first = "", ...others] = changes.map(({ group, field, from, to }) =>
    t("console.catalog.amounts.line.xp", {
      name: t(amountLabel(group, field)),
      old: formatNumber(from, language),
      new: formatNumber(to, language),
    }),
  );
  return { ...asks, body: first, facts: others.map((line) => <p key={line}>{line}</p>) };
}

/** The field of one amount. The catalog's search leads to it by its address, as to a drawer: it takes the focus instead. */
function useSought(amount: Amount) {
  const field = useRef<HTMLInputElement>(null);
  const { editing, close } = useDrawerAddress();
  const sought = editing === amount;
  useEffect(() => {
    if (sought) {
      field.current?.focus();
      close();
    }
  });
  return field;
}

/** One amount: what pays it, and the number, held as typed until the save checks it. */
function AmountRow({
  language,
  amount,
  value,
  wrong,
  busy,
  change,
}: Speaks &
  Readonly<{
    amount: Amount;
    value: string;
    wrong: boolean;
    busy: boolean;
    change: (typed: string) => void;
  }>) {
  const t = translatorFor(language);
  const id = useId();
  const field = useSought(amount);
  const name = t(amountLabel("xp", amount));
  const [min, max] = AMOUNT_RANGES.xp[amount];
  return (
    <ListRow
      tight
      language={language}
      art={AMOUNT_ART[amount]}
      title={name}
      action={
        <span className={styles.amount}>
          <span>
            <Input
              ref={field}
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              maxLength={6}
              aria-label={`${name} (XP)`}
              value={value}
              readOnly={busy}
              {...(wrong ? { "aria-invalid": true, "aria-describedby": id } : {})}
              onChange={({ target }) => change(target.value)}
            />
            <span aria-hidden="true">XP</span>
          </span>
          {wrong ? (
            <span id={id} role="alert" className={styles.wrong}>
              {t("hq.catalog.amounts.wrong", {
                min: formatNumber(min, language),
                max: formatNumber(max, language),
              })}
            </span>
          ) : null}
        </span>
      }
    />
  );
}

function AmountsForm({
  language,
  row,
  reload,
  refresh,
}: Speaks &
  Readonly<{ row: AmountsAdmin; reload: () => Promise<void>; refresh: () => Promise<void> }>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, AMOUNTS_API);
  const { saved, say } = useToast();
  const { ask, dialog } = useConfirmation(language);
  const { draft, put, drop } = useDraft(row, amountsDraftOf);
  const unchanged = useUnchanged(language);
  const [tried, setTried] = useState(false);
  const checked = checkAmounts(draft);
  const unsaved = XP_AMOUNTS.some((amount) => draft.xp[amount].trim() !== String(row.xp[amount]));
  /** Sent only while `part` still is what the question was made from. */
  const sendAsAsked = async (asked: Change, part: (now: AmountsAdmin) => unknown) => {
    const source = { path: AMOUNTS_API, read: readAmounts, known: row, renew: refresh };
    return (await unchanged(source, part)) !== null && (await send(asked)) !== null;
  };
  const save = () => {
    setTried(true);
    if (!checked.ok) {
      focusFirst();
      return;
    }
    const { doc } = checked;
    ask(
      questionOf(language, amountChanges(row, doc), {
        title: t("console.catalog.amounts.confirm"),
        confirmLabel: t("console.catalog.amounts.apply"),
        run: async () => {
          if (await sendAsAsked({ method: "PUT", path: "", payload: doc }, ({ xp }) => xp)) {
            saved();
            await reload();
            drop();
          }
        },
      }),
    );
  };
  const askBack = () =>
    ask(
      questionOf(language, revertChanges(row), {
        title: t("console.catalog.amounts.revertConfirm"),
        confirmLabel: t("console.catalog.amounts.revertApply"),
        run: async () => {
          const asked = { method: "POST", path: revertPath(""), payload: {} } as const;
          if (await sendAsAsked(asked, ({ xp, previous }) => ({ xp, previous }))) {
            say(t("console.catalog.reverted"));
            await reload();
          }
        },
      }),
    );
  const title = t("console.catalog.amounts.xp");
  return (
    <div className={styles.amounts}>
      <Part
        title={title}
        action={
          <RowMenu
            language={language}
            title={title}
            items={[
              row.revertible &&
                !unsaved && { label: t("hq.goBack"), icon: "undo", select: askBack },
            ]}
          />
        }
      >
        <List>
          {XP_AMOUNTS.map((amount) => (
            <AmountRow
              key={amount}
              language={language}
              amount={amount}
              value={draft.xp[amount]}
              wrong={tried && !checked.ok && checked.fields.has(`xp.${amount}`)}
              busy={busy}
              change={(typed) => put({ xp: { ...draft.xp, [amount]: typed } })}
            />
          ))}
        </List>
      </Part>
      <SaveBar
        language={language}
        unsaved={unsaved}
        saving={busy}
        discard={() => {
          drop();
          setTried(false);
        }}
        save={save}
      />
      {dialog}
    </div>
  );
}

/**
 * The XP that Questify pays (T-709c, FR-1403): what each thing brings, as one document. A save asks once and names every
 * amount that changes; what was paid already stays as it is.
 */
export function CatalogAmounts({ language }: Speaks) {
  const read = useConsoleRead(AMOUNTS_API, readAmounts);
  return (
    <Answer language={language} read={read}>
      {(row) => (
        <AmountsForm language={language} row={row} reload={read.reload} refresh={read.refresh} />
      )}
    </Answer>
  );
}
