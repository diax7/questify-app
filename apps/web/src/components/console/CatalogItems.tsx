"use client";

import {
  filledIn,
  visualsOf,
  type AchievementAdmin,
  type ItemAdmin,
  type ItemCreate,
  type ItemDoc,
  type ItemKind,
  type Language,
} from "@questify/shared";
import { useId, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { becomes } from "#src/components/console/Becomes.tsx";
import styles from "#src/components/console/catalog.module.css";
import { InBoth, bothWrong } from "#src/components/console/InBoth.tsx";
import { LongList } from "#src/components/console/LongList.tsx";
import { InBothViews, ItemCard, ItemPicture } from "#src/components/console/PlayerView.tsx";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useRowBack, type Rows } from "#src/components/console/use-row-back.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { Segments } from "#src/components/event/Choices.tsx";
import { Fixed } from "#src/components/event/Fixed.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import type { Change } from "#src/components/organizer/use-change.ts";
import { givenBy, itemBecoming } from "#src/lib/console-becoming.ts";
import {
  ACHIEVEMENTS_API,
  freshKey,
  newKeyAmong,
  readAchievements,
  rowPath,
  type Keyed,
} from "#src/lib/console-catalog.ts";
import {
  ITEMS_API,
  checkItem,
  checkNewItem,
  isItemDirty,
  itemDraftOf,
  itemHolds,
  itemsInOrder,
  newItemDraft,
  readItems,
  readSavedItem,
  withKind,
  type NewItemDraft,
} from "#src/lib/console-catalog-xp.ts";
import { textIn } from "#src/lib/console-daily.ts";
import { translatorFor, type Translate } from "#src/lib/language.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { FieldGroup } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { ListRow } from "#src/ui/ListRow.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Items = readonly ItemAdmin[];
type Achievements = readonly AchievementAdmin[];

const ROWS: Rows<ItemAdmin> = {
  path: ITEMS_API,
  read: readItems,
  holds: (id) => (items) => items.filter((item) => item.id === id).map(itemHolds),
};

const KINDS = ["character", "frame", "title"] as const satisfies readonly ItemKind[];

const CHARACTER_NAMES = {
  chest: "hq.catalog.art.chest",
  "sand-cat": "hq.catalog.art.sandCat",
  oryx: "hq.catalog.art.oryx",
  horse: "hq.catalog.art.horse",
} as const;

const isCharacter = (key: string): key is keyof typeof CHARACTER_NAMES =>
  Object.hasOwn(CHARACTER_NAMES, key);

/** What a picture is called for somebody who does not see it. */
const artName = (t: Translate, key: string): string =>
  isCharacter(key)
    ? t(CHARACTER_NAMES[key])
    : t("hq.catalog.art.frame", { number: Number(key.replace(/\D/g, "")) });

/** The pictures an item of this kind can have; a press puts one on. */
function ArtChoice({
  language,
  kind,
  value,
  busy,
  change,
}: Speaks &
  Readonly<{
    kind: ItemKind;
    value: string | null;
    busy: boolean;
    change: (key: string) => void;
  }>) {
  const t = translatorFor(language);
  const name = useId();
  return (
    <FieldGroup legend={t("console.catalog.items.art")}>
      <div className={styles.arts}>
        {visualsOf(kind).map((key) =>
          key === null ? null : (
            <label key={key} className={styles.art} title={artName(t, key)}>
              <input
                type="radio"
                name={name}
                value={key}
                aria-label={artName(t, key)}
                checked={value === key}
                disabled={busy}
                onChange={() => change(key)}
              />
              <ItemPicture kind={kind} visualKey={key} size={56} />
            </label>
          ),
        )}
      </div>
    </FieldGroup>
  );
}

type Opened = Speaks &
  Readonly<{
    /** Null for a new one. */
    item: ItemAdmin | null;
    source: Source<Items>;
    achievements: Achievements;
    close: () => void;
    done: (last: PostResult | null) => void;
  }>;

const firstDraft = (item: ItemAdmin | null): NewItemDraft =>
  item === null ? newItemDraft() : { id: item.id, kind: item.kind, ...itemDraftOf(item) };

/** The call that saves an item. A new one that is there by now has arrived the first time, so it is changed, not made. */
function callOf(id: string, doc: ItemDoc | ItemCreate, now: Items): Change {
  const { name, visualKey } = doc;
  return now.some((one) => one.id === id)
    ? { method: "PUT", path: rowPath(ITEMS_API, id), payload: { name, visualKey } }
    : { method: "POST", path: ITEMS_API, payload: doc };
}

const NOTHING: ReadonlySet<string> = new Set<string>();

/** What is typed about an item, what is wrong with it, and its save. */
function useItemForm({ language, item, source, done }: Opened) {
  const { draft, put } = useDraft(item, firstDraft);
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<Keyed | null>(null);
  const { busy, taken, save } = useSaving(language, done);
  const unchanged = useUnchanged(language);
  /** The id of a new one is made from its name and never one that is taken. */
  const newIdIn = (items: Items): string => {
    const there = items.map((one) => ({ key: one.id, holds: itemHolds(one) }));
    const { name } = draft;
    return newKeyAmong(there, sent, (ids) => freshKey(name.en, ids, { spare: "item", join: "-" }));
  };
  const id = item?.id ?? newIdIn(source.known);
  const checked = item === null ? checkNewItem({ ...draft, id }) : checkItem(draft);
  return {
    draft,
    wrong: tried && !checked.ok ? checked.fields : NOTHING,
    busy,
    // Only turning the kinds and pictures of a new one over loses nothing.
    unsaved:
      !taken &&
      (item === null ? `${draft.name.ar}${draft.name.en}` !== "" : isItemDirty(item, draft)),
    change: put,
    send: (form: HTMLFormElement) => {
      setTried(true);
      if (!checked.ok) {
        focusFirst(form);
        return;
      }
      const { doc } = checked;
      void save(async () => {
        const now = await unchanged(source, item === null ? newIdIn : ROWS.holds(id));
        if (now === null) {
          return null;
        }
        setSent({ key: id, holds: itemHolds({ ...doc, kind: draft.kind }) });
        return [callOf(id, doc, now)];
      });
    },
  };
}

function ItemDrawer(props: Opened) {
  const { language, item, achievements, close } = props;
  const t = translatorFor(language);
  const { draft, wrong, busy, unsaved, change, send } = useItemForm(props);
  const about = { achievements, artName: (key: string) => artName(t, key) };
  return (
    <FormDrawer
      language={language}
      title={item === null ? t("console.catalog.items.new") : textIn(item.name, language)}
      action={t(item === null ? "console.catalog.items.create" : "studio.save.save")}
      outcome={becomes(language, itemBecoming(item, draft, about, language))}
      busy={busy}
      unsaved={unsaved}
      close={close}
      send={send}
      before={
        <InBothViews
          language={language}
          view={(code) => (
            <ItemCard
              language={code}
              kind={draft.kind}
              visualKey={draft.visualKey}
              name={filledIn(draft.name)}
            />
          )}
        />
      }
    >
      {item === null ? (
        <Segments
          legend={t("console.catalog.items.kind")}
          options={KINDS.map((kind) => ({
            value: kind,
            label: t(`console.catalog.items.kind.${kind}`),
          }))}
          value={draft.kind}
          disabled={busy}
          change={(kind) => change(withKind(draft, kind))}
        />
      ) : null}
      <InBoth
        language={language}
        labels={{ ar: t("events.field.nameAr"), en: t("events.field.nameEn") }}
        value={draft.name}
        errors={bothWrong(language, wrong, "name", 60)}
        limit={60}
        busy={busy}
        change={(name) => change({ ...draft, name })}
      />
      {draft.kind === "title" ? null : item?.locked.art === "owned" ? (
        <Fixed
          label={t("console.catalog.items.art")}
          info={infoTip(t, "console.catalog.items.lock.owned")}
        >
          {artName(t, draft.visualKey ?? "")}
        </Fixed>
      ) : (
        <ArtChoice
          language={language}
          kind={draft.kind}
          value={draft.visualKey}
          busy={busy}
          change={(visualKey) => change({ ...draft, visualKey })}
        />
      )}
    </FormDrawer>
  );
}

function ItemList({
  language,
  items,
  achievements,
  back,
}: Speaks & Readonly<{ items: Items; achievements: Achievements; back: (id: string) => void }>) {
  const t = translatorFor(language);
  const list = useListFilter();
  const { editing, editHref } = useDrawerAddress();
  const found = items.filter(({ kind }) => list.show === "all" || list.show === kind);
  return (
    <>
      {/* No search of its own: the one in the head looks through every tab. */}
      <ListToolbar
        language={language}
        list={{ ...list, query: "" }}
        total={0}
        filters={[
          { key: "all", label: t("studio.list.all"), count: items.length },
          ...KINDS.map((kind) => ({
            key: kind,
            label: t(`hq.catalog.kind.${kind}`),
            count: items.filter((item) => item.kind === kind).length,
          })),
        ]}
      />
      {found.length === 0 ? (
        <NoMatch language={language} list={list} />
      ) : (
        <LongList
          key={list.show}
          language={language}
          label={t("console.catalog.tab.items")}
          rows={found}
          first={20}
          row={(item) => (
            <ListRow
              key={item.id}
              language={language}
              picture={<ItemPicture {...item} size={44} />}
              title={textIn(item.name, language)}
              href={editHref(item.id)}
              current={editing === item.id}
              facts={[t(`console.catalog.items.kind.${item.kind}`)]}
              figure={givenBy(item, achievements, language)}
              menu={[
                item.revertible && {
                  label: t("hq.goBack"),
                  icon: "undo",
                  select: () => back(item.id),
                },
              ]}
            />
          )}
        />
      )}
    </>
  );
}

/**
 * Questify's own items (T-709d, FR-1403, ADR-441): the characters, frames and titles that levels and achievements give,
 * each on a player as the app shows it. Organizers' souvenirs are theirs and not listed.
 */
export function CatalogItems({ language }: Speaks) {
  const read = useConsoleRead(ITEMS_API, readItems);
  const { state: given } = useConsoleRead(ACHIEVEMENTS_API, readAchievements);
  const { editing, adding, close } = useDrawerAddress();
  const { saved } = useToast();
  const { back, dialog } = useRowBack(language, ROWS, read.refresh);
  return (
    <>
      <Answer language={language} read={read}>
        {(items) => {
          const open = items.find(({ id }) => id === editing) ?? null;
          const achievements = given.kind === "ready" ? given.value : [];
          return (
            <>
              <ItemList
                language={language}
                items={itemsInOrder(items)}
                achievements={achievements}
                back={(id) => back(id, items)}
              />
              {open === null && !adding ? null : (
                <ItemDrawer
                  key={adding ? "new" : open?.id}
                  language={language}
                  item={adding ? null : open}
                  source={{ ...ROWS, known: items, renew: read.refresh }}
                  achievements={achievements}
                  close={close}
                  done={(last) => {
                    const now = open === null ? undefined : readSavedItem(last?.body);
                    saved(now && open ? () => back(open.id, now) : undefined);
                    close();
                    void read.reload();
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
