"use client";

import {
  formatNumber,
  type AchievementAdmin,
  type ItemAdmin,
  type Language,
} from "@questify/shared";
import { useRef, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { becomes } from "#src/components/console/Becomes.tsx";
import styles from "#src/components/console/catalog.module.css";
import { InBoth, bothWrong } from "#src/components/console/InBoth.tsx";
import {
  BadgePicture,
  InBothViews,
  ItemPicture,
  Name,
} from "#src/components/console/PlayerView.tsx";
import views from "#src/components/console/player-view.module.css";
import { useAgreed, type Question } from "#src/components/console/use-agreed.ts";
import { useRowBack } from "#src/components/console/use-row-back.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { NumberField } from "#src/components/NumberField.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { MEDAL_ART } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import { achievementBecoming } from "#src/lib/console-becoming.ts";
import {
  ACHIEVEMENTS_API,
  TIERS,
  achievementDraftOf,
  checkAchievement,
  isAchievementDirty,
  loweredTiersOf,
  readAchievements,
  rowPath,
  unlockChoices,
  type AchievementDraft,
} from "#src/lib/console-catalog.ts";
import { ITEMS_API, readItems } from "#src/lib/console-catalog-xp.ts";
import { textIn } from "#src/lib/console-daily.ts";
import { translatorFor, type Translate } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Muted, Notice, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Field, FieldGroup, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Items = readonly ItemAdmin[];
type Tier = (typeof TIERS)[number];

const tierName = (t: Translate, tier: Tier): string => t(`console.catalog.achievements.${tier}`);

/**
 * What a lower number pays, in one question (ADR-437): each lowered tier with its XP, whether its item comes with it, and
 * that going back takes nothing away again.
 */
const payingOf =
  (language: Language, name: string): Question =>
  (body) => {
    const t = translatorFor(language);
    const lowered = loweredTiersOf(body);
    if (lowered === undefined) {
      return undefined;
    }
    const [first = "", ...others] = TIERS.flatMap((tier) => {
      const pays = lowered[tier];
      const xp = formatNumber(pays?.xp ?? 0, language);
      const line = t("console.catalog.lower.line", { tier: tierName(t, tier), xp });
      return pays === undefined
        ? []
        : [pays.itemId === null ? line : `${line} ${t("console.catalog.lower.item")}`];
    });
    return {
      title: t("console.catalog.lower.title", { name }),
      body: first,
      facts: (
        <>
          {others.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <Muted>{t("console.catalog.lower.undo")}</Muted>
        </>
      ),
      confirmLabel: t("console.catalog.lower.pay"),
      tone: "danger",
    };
  };

const Medal = ({ tier }: Readonly<{ tier: Tier }>) => (
  <ArtImage src={WEB_ART[MEDAL_ART[tier]]} width={20} height={20} />
);

/** What each medal takes, as far as it is typed. */
function Medals({
  language,
  of,
}: Speaks & Readonly<{ of: Readonly<Record<Tier, number | string>> }>) {
  const t = translatorFor(language);
  return (
    <span className={styles.medals}>
      {TIERS.map((tier) => (
        <span key={tier}>
          <Medal tier={tier} />
          <ScreenReaderOnly>{tierName(t, tier)} </ScreenReaderOnly>
          {typeof of[tier] === "number" ? formatNumber(Number(of[tier]), language) : of[tier]}
        </span>
      ))}
    </span>
  );
}

function AchievementRow({
  language,
  row,
  items,
  back,
}: Speaks & Readonly<{ row: AchievementAdmin; items: Items; back: () => void }>) {
  const t = translatorFor(language);
  const { editing, editHref } = useDrawerAddress();
  const unlocks = items.find(({ id }) => id === row.item?.itemId);
  return (
    <ListRow
      language={language}
      picture={<BadgePicture visualKey={row.visualKey} size={44} />}
      title={textIn(row.name, language)}
      href={editHref(row.id)}
      current={editing === row.id}
      facts={[
        <span key="takes" className={styles.takes}>
          <span>{t(`console.catalog.achievements.metric.${row.metric}`)}</span>
          <Medals language={language} of={row} />
        </span>,
      ]}
      figure={
        unlocks === undefined ? null : (
          <span className={styles.with}>
            <ScreenReaderOnly>
              {t("console.catalog.achievements.unlocks")}:{" "}
              {tierName(t, row.item?.tier ?? "gold")}{" "}
            </ScreenReaderOnly>
            <Medal tier={row.item?.tier ?? "gold"} />
            <ItemPicture {...unlocks} size={28} />
            <span className={styles.itemName}>{textIn(unlocks.name, language)}</span>
          </span>
        )
      }
      menu={[row.revertible && { label: t("hq.goBack"), icon: "undo", select: back }]}
    />
  );
}

/** What is typed about an achievement, what is wrong with it, and its save; one that pays players asks first. */
function useAchievementForm(
  language: Language,
  row: AchievementAdmin,
  done: (asked: boolean) => void,
) {
  const [draft, setDraft] = useState(() => achievementDraftOf(row));
  const [tried, setTried] = useState(false);
  const agreed = useAgreed(language);
  const asked = useRef(false);
  const { busy, taken, save } = useSaving(language, () => done(asked.current), agreed.own);
  const checked = checkAchievement(row, draft);
  const send = (form: HTMLFormElement) => {
    setTried(true);
    if (!checked.ok) {
      focusFirst(form);
      return;
    }
    const { doc } = checked;
    void agreed.start(payingOf(language, textIn(row.name, language)), (yes) => {
      asked.current = yes;
      const payload = yes ? { ...doc, confirmed: true } : doc;
      return save([{ method: "PUT", path: rowPath(ACHIEVEMENTS_API, row.id), payload }]);
    });
  };
  return {
    draft,
    wrong: tried && !checked.ok ? checked.fields : NOTHING,
    busy,
    dialog: agreed.dialog,
    unsaved: !taken && isAchievementDirty(row, draft),
    change: (part: Partial<AchievementDraft>) => setDraft({ ...draft, ...part }),
    send,
  };
}

const NOTHING: ReadonlySet<string> = new Set<string>();

type Form = ReturnType<typeof useAchievementForm>;

/** How much each medal takes. */
function Goals({
  language,
  metric,
  form: { draft, wrong, busy, change },
}: Speaks & Readonly<{ metric: AchievementAdmin["metric"]; form: Form }>) {
  const t = translatorFor(language);
  const invalid = TIERS.some((tier) => wrong.has(tier)) || wrong.has("thresholds");
  return (
    <FieldGroup legend={t(`console.catalog.achievements.metric.${metric}`)}>
      <div className={styles.goals}>
        {TIERS.map((tier) => (
          <NumberField
            key={tier}
            label={tierName(t, tier)}
            value={draft[tier]}
            invalid={invalid}
            disabled={busy}
            change={(typed) => change({ [tier]: typed })}
          />
        ))}
      </div>
      {invalid ? (
        <p role="alert" className={styles.wrong}>
          {t("hq.catalog.tiers.wrong")}
        </p>
      ) : null}
    </FieldGroup>
  );
}

/** The item it gives, of those that nothing else gives, and the medal that brings it. */
function Unlocks({
  language,
  id,
  items,
  form: { draft, busy, change },
}: Speaks & Readonly<{ id: string; items: Items; form: Form }>) {
  const t = translatorFor(language);
  return (
    <FieldGroup layout="columns">
      <Field label={t("console.catalog.achievements.unlocks")}>
        <Select
          value={draft.itemId}
          disabled={busy}
          onChange={(chose) => change({ itemId: chose.target.value })}
        >
          <option value="">{t("console.catalog.achievements.noItem")}</option>
          {unlockChoices(items, id).map((item) => (
            <option key={item.id} value={item.id}>
              {textIn(item.name, language)} · {t(`console.catalog.items.kind.${item.kind}`)}
            </option>
          ))}
        </Select>
      </Field>
      {draft.itemId === "" ? null : (
        <Field label={t("console.catalog.achievements.unlocksTier")}>
          <Select
            value={draft.itemTier}
            disabled={busy}
            onChange={(chose) => {
              const itemTier = TIERS.find((tier) => tier === chose.target.value);
              change(itemTier === undefined ? {} : { itemTier });
            }}
          >
            {TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {tierName(t, tier)}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </FieldGroup>
  );
}

/** An achievement as its player gets it: the badge with the medal that brings the item, and the item. */
function AchievementCard({
  language,
  visualKey,
  draft,
  gift,
}: Speaks & Readonly<{ visualKey: string; draft: AchievementDraft; gift: ItemAdmin | undefined }>) {
  const tier = draft.itemTier;
  return (
    <div className={views.show}>
      <BadgePicture visualKey={visualKey} {...(gift === undefined ? {} : { tier })} size={72} />
      <Name>{textIn(draft.name, language)}</Name>
      <Medals language={language} of={draft} />
      {gift === undefined ? null : (
        <span className={styles.gift}>
          <span className={views.quiet}>
            {tierName(translatorFor(language), tier)} · <bdi>{draft[tier]}</bdi>
          </span>
          <span className={styles.with}>
            <ItemPicture {...gift} size={32} />
            {textIn(gift.name, language)}
          </span>
        </span>
      )}
    </div>
  );
}

function AchievementDrawer({
  language,
  row,
  items,
  close,
  done,
}: Speaks &
  Readonly<{
    row: AchievementAdmin;
    /** Null while they could not be read: then what it unlocks stays as it is and is not shown. */
    items: Items | null;
    close: () => void;
    done: (asked: boolean) => void;
  }>) {
  const t = translatorFor(language);
  const form = useAchievementForm(language, row, done);
  const { draft, wrong, busy, unsaved, change, send, dialog } = form;
  return (
    <>
      <FormDrawer
        language={language}
        title={textIn(row.name, language)}
        action={t("studio.save.save")}
        outcome={becomes(language, achievementBecoming(row, draft, items ?? [], language))}
        busy={busy}
        unsaved={unsaved}
        close={close}
        send={send}
        before={
          <InBothViews
            language={language}
            view={(code) => (
              <AchievementCard
                language={code}
                visualKey={row.visualKey}
                draft={draft}
                gift={items?.find(({ id }) => id === draft.itemId)}
              />
            )}
          />
        }
      >
        <InBoth
          language={language}
          labels={{ ar: t("events.field.nameAr"), en: t("events.field.nameEn") }}
          value={draft.name}
          errors={bothWrong(language, wrong, "name", 60)}
          limit={60}
          busy={busy}
          change={(name) => change({ name })}
        />
        <Goals language={language} metric={row.metric} form={form} />
        {items === null ? null : (
          <Unlocks language={language} id={row.id} items={items} form={form} />
        )}
      </FormDrawer>
      {dialog}
    </>
  );
}

/**
 * The achievements (T-709b, T-709c, FR-1403): what each counts, how much every medal takes and what it unlocks. A lower
 * number pays XP and the item to everyone who then has it, and nothing takes them back, so such a change asks once
 * (ADR-437).
 */
export function CatalogAchievements({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useConsoleRead(ACHIEVEMENTS_API, readAchievements);
  const { state: given, reload: readItemsAgain } = useConsoleRead(ITEMS_API, readItems);
  const { editing, close } = useDrawerAddress();
  const { saved } = useToast();
  const items = given.kind === "ready" ? given.value : null;
  // A change can give an item another source, so both are read again.
  const reload = async () => {
    await Promise.all([read.reload(), readItemsAgain()]);
  };
  const { back, dialog } = useRowBack(language, ACHIEVEMENTS_API, reload);
  const goBack = (row: AchievementAdmin) =>
    back(row.id, payingOf(language, textIn(row.name, language)));
  return (
    <>
      {given.kind === "failed" ? (
        <Notice tone="warning" role="alert">
          {t("console.catalog.achievements.itemsFailed")}{" "}
          <Button size="sm" onClick={() => void readItemsAgain()}>
            {t("common.retry")}
          </Button>
        </Notice>
      ) : null}
      <Answer language={language} read={read}>
        {(rows) => {
          const open = rows.find(({ id }) => id === editing);
          return (
            <>
              <List label={t("console.catalog.tab.achievements")}>
                {rows.map((row) => (
                  <AchievementRow
                    key={row.id}
                    language={language}
                    row={row}
                    items={items ?? []}
                    back={() => goBack(row)}
                  />
                ))}
              </List>
              {open === undefined ? null : (
                <AchievementDrawer
                  key={open.id}
                  language={language}
                  row={open}
                  items={items}
                  close={close}
                  done={(asked) => {
                    saved(asked ? undefined : () => goBack(open));
                    close();
                    void reload();
                  }}
                />
              )}
            </>
          );
        }}
      </Answer>
      {dialog}
    </>
  );
}
