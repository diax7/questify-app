"use client";

import {
  visualsOf,
  type AchievementAdmin,
  type ItemAdmin,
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
import { useRowBack } from "#src/components/console/use-row-back.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { Segments } from "#src/components/event/Choices.tsx";
import { Fixed } from "#src/components/event/Fixed.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import type { Change } from "#src/components/organizer/use-change.ts";
import { givenBy, itemBecoming } from "#src/lib/console-becoming.ts";
import {
  ACHIEVEMENTS_API,
  freshKey,
  readAchievements,
  rowPath,
  type Checked,
} from "#src/lib/console-catalog.ts";
import {
  ITEMS_API,
  checkItem,
  checkNewItem,
  itemsInOrder,
  newItemDraft,
  readItems,
  withKind,
  type NewItemDraft,
} from "#src/lib/console-catalog-xp.ts";
import { textIn } from "#src/lib/console-daily.ts";
import { findsText } from "#src/lib/find-text.ts";
import { translatorFor, type Translate } from "#src/lib/language.ts";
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
    items: Items;
    achievements: Achievements;
    close: () => void;
    done: () => void;
  }>;

/** The call that saves an item, or the fields that are wrong in it. */
function saveOf(draft: NewItemDraft, { item, items }: Opened): Checked<Change> {
  if (item === null) {
    const taken = items.map(({ id }) => id);
    const id = freshKey(draft.name.en, taken, { spare: "item", join: "-" });
    const checked = checkNewItem({ ...draft, id });
    return checked.ok
      ? { ok: true, doc: { method: "POST", path: ITEMS_API, payload: checked.doc } }
      : checked;
  }
  const checked = checkItem(draft);
  return checked.ok
    ? { ok: true, doc: { method: "PUT", path: rowPath(ITEMS_API, item.id), payload: checked.doc } }
    : checked;
}

const NOTHING: ReadonlySet<string> = new Set<string>();

/** What is typed about an item, what is wrong with it, and its save. */
function useItemForm(opened: Opened) {
  const { language, item, done } = opened;
  const [first] = useState<NewItemDraft>(() => item ?? newItemDraft());
  const [draft, setDraft] = useState(first);
  const [tried, setTried] = useState(false);
  const { busy, taken, save } = useSaving(language, done);
  const checked = saveOf(draft, opened);
  return {
    draft,
    wrong: tried && !checked.ok ? checked.fields : NOTHING,
    busy,
    // Only turning the kinds and pictures of a new one over loses nothing.
    unsaved:
      !taken &&
      (JSON.stringify(draft.name) !== JSON.stringify(first.name) ||
        (item !== null && draft.visualKey !== item.visualKey)),
    change: setDraft,
    send: (form: HTMLFormElement) => {
      setTried(true);
      if (checked.ok) {
        void save([checked.doc]);
      } else {
        focusFirst(form);
      }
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
              name={draft.name}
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
  const found = items.filter(
    (item) =>
      (list.show === "all" || list.show === item.kind) &&
      findsText(list.query, [item.name.ar, item.name.en, givenBy(item, achievements, language)]),
  );
  return (
    <>
      <ListToolbar
        language={language}
        list={list}
        total={items.length}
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
          key={`${list.show} ${list.query}`}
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
  const { back, dialog } = useRowBack(language, ITEMS_API, read.reload);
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
                back={back}
              />
              {open === null && !adding ? null : (
                <ItemDrawer
                  key={adding ? "new" : open?.id}
                  language={language}
                  item={adding ? null : open}
                  items={items}
                  achievements={achievements}
                  close={close}
                  done={() => {
                    saved(open === null ? undefined : () => back(open.id));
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
