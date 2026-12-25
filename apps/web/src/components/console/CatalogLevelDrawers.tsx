"use client";

import { formatNumber, type ItemAdmin, type Language } from "@questify/shared";
import { becomes } from "#src/components/console/Becomes.tsx";
import styles from "#src/components/console/catalog.module.css";
import { InBoth, bothWrong } from "#src/components/console/InBoth.tsx";
import { Crest, InBothViews, ItemPicture, Name } from "#src/components/console/PlayerView.tsx";
import views from "#src/components/console/player-view.module.css";
import { levelKey, titleKey, type Levels } from "#src/components/console/use-levels.tsx";
import { Fixed } from "#src/components/event/Fixed.tsx";
import { NumberField } from "#src/components/NumberField.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import type { Becoming } from "#src/lib/console-becoming.ts";
import { wholeNumber } from "#src/lib/console-catalog.ts";
import {
  canRemoveTop,
  rewardChoices,
  titleOf,
  type XpRowDraft,
} from "#src/lib/console-catalog-xp.ts";
import { textIn } from "#src/lib/console-daily.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Field, Select } from "#src/ui/Field.tsx";
import { InfoTip } from "#src/ui/InfoTip.tsx";

type Speaks = Readonly<{ language: Language }>;
type Items = readonly ItemAdmin[];

const NO_NAME = { ar: "", en: "" } as const;

/** Save sends all that is typed on the page: what changes in this drawer by its name, the rest as a number. */
function outcomeHere(language: Language, becoming: readonly Becoming[], here: string) {
  const mine = becoming.filter(({ at }) => at === here);
  return becomes(language, mine, becoming.length - mine.length);
}

/** A level as its player meets it: the crest, what the player is called now, and what came with it. */
function LevelCard({
  language,
  row: { level, xpFrom },
  title,
  reward,
}: Speaks &
  Readonly<{ row: XpRowDraft; title: typeof NO_NAME | ItemAdmin["name"]; reward?: ItemAdmin }>) {
  const t = translatorFor(language);
  const start = wholeNumber(xpFrom);
  return (
    <div className={views.show}>
      <Crest level={level} size={64} />
      <Name>{textIn(title, language)}</Name>
      {Number.isNaN(start) ? null : (
        <bdi className={views.quiet}>{t("explore.xp", { xp: formatNumber(start, language) })}</bdi>
      )}
      {reward === undefined ? null : (
        <span className={styles.with}>
          <ItemPicture {...reward} size={36} />
          {textIn(reward.name, language)}
        </span>
      )}
    </div>
  );
}

/** What the level gives: one of the items nothing else gives. Once somebody has reached the level it stays. */
function Reward({
  language,
  row: { level, itemId, reached },
  items,
  wrong,
  levels: { rows, busy, changeLevel },
}: Speaks & Readonly<{ row: XpRowDraft; items: Items; wrong: boolean; levels: Levels }>) {
  const t = translatorFor(language);
  const label = t("console.catalog.xp.reward");
  if (reached) {
    const held = items.find(({ id }) => id === itemId);
    return (
      <Fixed
        label={label}
        info={
          <InfoTip label={t("common.info")}>{t("console.catalog.xp.locked", { level })}</InfoTip>
        }
      >
        {held === undefined ? t("console.catalog.xp.noReward") : textIn(held.name, language)}
      </Fixed>
    );
  }
  return (
    <Field label={label} error={wrong ? t("hq.catalog.reward.wrong") : undefined}>
      <Select
        value={itemId ?? ""}
        disabled={busy}
        onChange={({ target }) => changeLevel(level, { itemId: target.value || null })}
      >
        <option value="">{t("console.catalog.xp.noReward")}</option>
        {rewardChoices(items, rows, itemId).map((item) => (
          <option key={item.id} value={item.id}>
            {textIn(item.name, language)} · {t(`console.catalog.items.kind.${item.kind}`)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** One level: where it starts and what it gives. What is typed waits in the page; Save sends all of it. */
export function LevelDrawer({
  language,
  level,
  items,
  levels,
  becoming,
}: Speaks &
  Readonly<{ level: number; items: Items; levels: Levels; becoming: readonly Becoming[] }>) {
  const t = translatorFor(language);
  const { close } = useDrawerAddress();
  const { typed, rows, titles, wrong, busy, changeLevel, removeTop, save } = levels;
  const row = typed.rows[level - 1];
  const below = typed.rows[level - 2];
  if (row === undefined || below === undefined) {
    return null;
  }
  const least = wholeNumber(below.xpFrom);
  const marked = wrong.has(levelKey(level));
  const tooLow = marked && !(wholeNumber(row.xpFrom) > least);
  const reward = items.find(({ id }) => id === row.itemId);
  return (
    <FormDrawer
      language={language}
      title={t("console.catalog.xp.level", { level: formatNumber(level, language) })}
      menu={[
        level === rows.length &&
          canRemoveTop(rows) && {
            label: t("hq.catalog.levels.deleteTop"),
            icon: "trash",
            danger: true,
            select: () => {
              close();
              removeTop();
            },
          },
      ]}
      action={t("studio.save.save")}
      outcome={outcomeHere(language, becoming, levelKey(level))}
      busy={busy}
      unsaved={false}
      close={close}
      send={save}
      before={
        <InBothViews
          language={language}
          view={(code) => (
            <LevelCard
              language={code}
              row={row}
              title={titleOf(titles, level)?.name ?? NO_NAME}
              {...(reward === undefined ? {} : { reward })}
            />
          )}
        />
      }
    >
      <NumberField
        label={t("console.catalog.xp.start")}
        value={row.xpFrom}
        invalid={tooLow}
        error={t("hq.catalog.start.wrong", {
          level: formatNumber(level - 1, language),
          xp: formatNumber(Number.isNaN(least) ? 0 : least, language),
        })}
        disabled={busy}
        change={(xpFrom) => changeLevel(level, { xpFrom })}
      />
      <Reward
        language={language}
        row={row}
        items={items}
        wrong={marked && row.itemId === null}
        levels={levels}
      />
    </FormDrawer>
  );
}

/** One title: what players are called and from which level on. The first one stays at level 1. */
export function TitleDrawer({
  language,
  at,
  levels,
  becoming,
}: Speaks & Readonly<{ at: number; levels: Levels; becoming: readonly Becoming[] }>) {
  const t = translatorFor(language);
  const { close } = useDrawerAddress();
  const { typed, wrong, wrongNames, busy, changeTitle, removeTitle, save } = levels;
  const title = typed.titles[at];
  if (title === undefined) {
    return null;
  }
  const { name, levelFrom } = title;
  const marked = wrong.has(titleKey(at));
  const first = levelFrom === "1" && !wrongNames.has(`${at}.levelFrom`);
  const from = wholeNumber(levelFrom);
  return (
    <FormDrawer
      language={language}
      title={textIn(name, language) || t("console.catalog.levels.add")}
      menu={[
        !first && {
          label: t("hq.catalog.title.remove"),
          icon: "trash",
          danger: true,
          select: () => {
            close();
            removeTitle(at);
          },
        },
      ]}
      action={t("studio.save.save")}
      outcome={outcomeHere(language, becoming, titleKey(at))}
      busy={busy}
      unsaved={false}
      close={close}
      send={save}
      before={
        <InBothViews
          language={language}
          view={(code) => (
            <div className={views.show}>
              {Number.isNaN(from) ? null : <Crest level={from} size={64} />}
              <Name>{textIn(name, code)}</Name>
            </div>
          )}
        />
      }
    >
      <InBoth
        language={language}
        labels={{ ar: t("events.field.nameAr"), en: t("events.field.nameEn") }}
        value={name}
        errors={marked ? bothWrong(language, wrongNames, `${at}.name`, 40) : {}}
        limit={40}
        busy={busy}
        change={(next) => changeTitle(at, { name: next })}
      />
      {first ? (
        <Fixed label={t("console.catalog.levels.from")}>1</Fixed>
      ) : (
        <NumberField
          label={t("console.catalog.levels.from")}
          value={levelFrom}
          invalid={marked && wrongNames.has(`${at}.levelFrom`)}
          error={t("console.catalog.levels.needFirst")}
          disabled={busy}
          change={(typedLevel) => changeTitle(at, { levelFrom: typedLevel })}
        />
      )}
    </FormDrawer>
  );
}
