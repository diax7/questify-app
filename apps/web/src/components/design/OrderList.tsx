"use client";

import { useEffect, useId, useRef, type HTMLAttributes, type ReactNode } from "react";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { Lock } from "#src/components/design/OffChip.tsx";
import { useCarry } from "#src/components/design/use-carry.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Translate } from "#src/lib/language.ts";
import { placeAmong } from "#src/lib/layout-editor.ts";
import { Button } from "#src/ui/Button.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Switch } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** One thing of the app that has a place in an order. */
export type OrderItem<Key extends string> = Readonly<{
  key: Key;
  title: string;
  shown: boolean;
  /** Never hidden: a lock stands where the others have a switch. */
  locked: boolean;
  /** A chip beside the name. */
  note?: ReactNode;
  /** It waits for words of the organizer: until then it is not drawn, shown or not. */
  empty?: boolean;
  /** Its own words, edited in place under the row. */
  editor?: ReactNode;
  /** Takes it away: only something the organizer made. */
  remove?: (() => void) | undefined;
}>;

/** One that stands between them and that the app gives its place: it has no handle and no menu. */
export type FixedItem<Key extends string> = Readonly<{
  key: Key;
  title: string;
  note?: ReactNode;
  /** What stands where the others have their switch: a `Lock`, or the way to where it is switched. */
  fixed: ReactNode;
}>;

/** What may be done to one item of a list: shown or not, or nothing, with a lock that says so. */
export function ShownSwitch({
  title,
  shown,
  locked,
  show,
}: Readonly<{
  title: string;
  shown: boolean;
  locked: boolean;
  show?: ((shown: boolean) => void) | undefined;
}>) {
  const t = useTranslator(useDesign().language);
  return locked || show === undefined ? (
    <Lock says={t("layout.alwaysShown")} />
  ) : (
    <Switch
      label={<ScreenReaderOnly>{t("layout.show", { item: title })}</ScreenReaderOnly>}
      checked={shown}
      onChange={({ target }) => show(target.checked)}
    />
  );
}

/** What is open under a row: its words, and the way back to the row. */
function Editor({
  id,
  title,
  close,
  children,
}: Readonly<{ id: string; title: string; close: () => void; children: ReactNode }>) {
  const t = useTranslator(useDesign().language);
  return (
    <li id={id} data-editor="" data-card="" className={styles.editor}>
      <div role="group" aria-label={title} className={styles.editorBody}>
        {children}
        <Button size="sm" onClick={close}>
          {t("layout.closeEditor")}
        </Button>
      </div>
    </li>
  );
}

/** What a row's menu offers: a place up, a place down, and taking away what the organizer made. */
const menuOf = (
  {
    place,
    last,
    remove,
  }: Readonly<{ place: number; last: number; remove?: (() => void) | undefined }>,
  step: (by: -1 | 1) => void,
  t: Translate,
): MenuItems => [
  place > 0 && { label: t("design.up"), icon: "arrowUp", select: () => step(-1) },
  place < last && { label: t("design.down"), icon: "arrowDown", select: () => step(1) },
  remove !== undefined && {
    label: t("layout.removeConfirm"),
    icon: "trash",
    danger: true,
    select: remove,
  },
];

/** One item: its handle, its name, whether it is shown, its menu, and its words under it while they are open. */
function OrderRow<Key extends string>({
  item: { key, title, shown, locked, note, empty = false, editor },
  id,
  opened,
  grip,
  menu,
  toggle,
  show,
}: Readonly<{
  item: OrderItem<Key>;
  id: string;
  opened: boolean;
  grip: HTMLAttributes<HTMLElement>;
  menu: MenuItems;
  toggle: () => void;
  show: (key: Key, shown: boolean) => void;
}>) {
  const { language } = useDesign();
  const t = useTranslator(language);
  // The row's own button opens and closes its words, so it is where the focus belongs once they are closed.
  const close = () => {
    document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(id)}"]`)?.focus();
    toggle();
  };
  return (
    <>
      <ListRow
        tight
        language={language}
        title={title}
        opens={editor === undefined ? undefined : { id, opened, toggle }}
        state={note}
        facts={empty ? [t("design.empty")] : []}
        picture={
          <span
            aria-hidden="true"
            className={styles.grip}
            title={t("layout.drag", { item: title })}
            {...grip}
          >
            <Icon name="grip" />
          </span>
        }
        action={
          <ShownSwitch
            title={title}
            shown={shown}
            locked={locked}
            show={(next) => show(key, next)}
          />
        }
        menu={menu}
      />
      {opened ? (
        <Editor id={id} title={title} close={close}>
          {editor}
        </Editor>
      ) : null}
    </>
  );
}

/** One the app gives its place, in line with the ones around it: it keeps the room of their handle and of their menu. */
function FixedRow({ item: { title, note, fixed } }: Readonly<{ item: FixedItem<string> }>) {
  const { language } = useDesign();
  return (
    <ListRow
      tight
      language={language}
      title={title}
      state={note}
      picture={<span />}
      action={fixed}
      menuRoom
    />
  );
}

/** Whose words are open, and the press that opens others or none. */
export type Opened = Readonly<{
  open: string | null;
  edit: (key: string | null) => void;
}>;

type Item<Key extends string> = OrderItem<Key> | FixedItem<Key>;

type Props<Key extends string> = Opened &
  Readonly<{
    label: string;
    items: readonly Item<Key>[];
    show: (key: Key, shown: boolean) => void;
    /** Puts one at a place among the items that move. */
    move: (key: Key, place: number) => void;
  }>;

/** The id of an item's open words in a list with this id. */
export const editorId = (list: string, key: string): string => `${list}-${key}`;

/**
 * Tells a screen reader where an item stands, the fixed ones counted, once the list is drawn with it at the `place` it was
 * moved to among those that move. A fast hand moves it on before each drawing is there: an older one says nothing.
 */
function useTold<Key extends string>(items: readonly Item<Key>[], moving: readonly Key[]) {
  const { language, tell } = useDesign();
  const t = useTranslator(language);
  const moved = useRef<Readonly<{ key: Key; place: number }> | null>(null);
  useEffect(() => {
    if (moved.current === null) return;
    const { key, place } = moved.current;
    if (moving.indexOf(key) !== place) return;
    moved.current = null;
    const position = items.findIndex((item) => item.key === key) + 1;
    const item = items[position - 1]?.title ?? "";
    tell(t("design.position", { item, position, total: items.length }));
  });
  return (key: Key, place: number) => {
    moved.current = { key, place };
  };
}

/**
 * Things in the order players see them. A row is carried to its place by its handle, or moved from its menu, which is the
 * keyboard's way; the phone follows while it is still in the hand. A row with words of its own opens under itself.
 */
export function OrderList<Key extends string>({
  id: givenId,
  label,
  items,
  open,
  edit,
  show,
  move,
}: Props<Key> & Readonly<{ id?: string }>) {
  const { language } = useDesign();
  const t = useTranslator(language);
  const ownId = useId();
  const id = givenId ?? ownId;
  const box = useRef<HTMLDivElement>(null);
  const byKey = new Map(items.map((item) => [item.key, item]));
  const moving = items.filter((item) => !("fixed" in item)).map(({ key }) => key);
  const tellPlace = useTold(items, moving);
  const put = (key: Key, place: number) => {
    tellPlace(key, place);
    move(key, place);
  };
  // A row in the hand is over the rows as they are drawn, the fixed ones among them.
  function carry(key: Key, row: number): void {
    put(
      key,
      placeAmong(order, key, row, (other) => moving.includes(other)),
    );
  }
  const { order, grip, slide } = useCarry({
    list: box,
    keys: [...byKey.keys()],
    move: carry,
    close: () => edit(null),
  });
  const step = (key: Key) => (by: -1 | 1) => {
    slide();
    put(key, moving.indexOf(key) + by);
  };
  return (
    <div ref={box} className={styles.order}>
      <List ordered label={label}>
        {order.map((key) => {
          const item = byKey.get(key);
          if (item === undefined) return null;
          if ("fixed" in item) return <FixedRow key={key} item={item} />;
          const opened = open === key;
          const place = moving.indexOf(key);
          return (
            <OrderRow
              key={key}
              item={item}
              id={editorId(id, key)}
              opened={opened}
              grip={grip(key)}
              menu={menuOf({ place, last: moving.length - 1, remove: item.remove }, step(key), t)}
              toggle={() => edit(opened ? null : key)}
              show={show}
            />
          );
        })}
      </List>
    </div>
  );
}
