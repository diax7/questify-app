"use client";

import type { Language, LayoutList } from "@questify/shared";
import { useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import shared from "#src/components/console/console.module.css";
import styles from "#src/components/console/order.module.css";
import { useCarry } from "#src/components/design/use-carry.ts";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import { translatorFor } from "#src/lib/language.ts";
import { moveTo, setShown } from "#src/lib/layout-editor.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Switch } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** One thing of the app that has a place in an order. */
export type Placed<Key extends string> = Readonly<{
  key: Key;
  title: string;
  /** Never hidden: a lock stands where the others have a switch. */
  locked: boolean;
  /** Its picture, beside the handle. */
  art?: WebArtName;
  facts?: readonly ReactNode[];
  /** The drawer with what it holds. */
  href?: string;
  /** While it holds nothing there is nothing to show or hide: what fills it, in the place of its switch. */
  fill?: ReactNode;
}>;

/** What is locked has no switch, so nothing else has to be kept from being hidden. */
const NOTHING: ReadonlySet<never> = new Set<never>();

type Speaks = Readonly<{ language: Language }>;

/** Whether players see it: a switch, or a lock where that never changes. */
function Shown({
  language,
  title,
  locked,
  shown,
  show,
}: Speaks &
  Readonly<{ title: string; locked: boolean; shown: boolean; show: (shown: boolean) => void }>) {
  const t = translatorFor(language);
  const always = t("layout.alwaysShown");
  return locked ? (
    <span className={styles.lock} role="img" aria-label={always} title={always}>
      <Icon name="lock" />
    </span>
  ) : (
    <Switch
      label={<ScreenReaderOnly>{t("layout.show", { item: title })}</ScreenReaderOnly>}
      checked={shown}
      onChange={({ target }) => show(target.checked)}
    />
  );
}

function PlacedRow<Key extends string>({
  language,
  item: { title, locked, art, facts = [], href, fill },
  grip,
  menu,
  shown,
  show,
}: Speaks &
  Readonly<{
    item: Placed<Key>;
    grip: HTMLAttributes<HTMLElement>;
    menu: MenuItems;
    shown: boolean;
    show: (shown: boolean) => void;
  }>) {
  const drag = translatorFor(language)("layout.drag", { item: title });
  return (
    <ListRow
      tight
      language={language}
      title={title}
      href={href}
      facts={facts}
      picture={
        <span className={styles.lead}>
          <span aria-hidden="true" className={styles.grip} title={drag} {...grip}>
            <Icon name="grip" />
          </span>
          {art === undefined ? null : <ArtImage src={WEB_ART[art]} width={44} height={44} />}
        </span>
      }
      action={
        fill ?? (
          <Shown language={language} title={title} locked={locked} shown={shown} show={show} />
        )
      }
      menu={menu}
    />
  );
}

/**
 * Things in the order players see them, as on the event's own Layout page (`components/design/OrderList.tsx`). A row is
 * carried to its place by its handle, or moved from its menu, which is the keyboard's way. While `saving` nothing can be
 * changed: it would not be in what is saved.
 */
export function Order<Key extends string>({
  language,
  label,
  items,
  list,
  saving,
  change,
}: Speaks &
  Readonly<{
    label: string;
    items: readonly Placed<Key>[];
    list: LayoutList<Key>;
    saving: boolean;
    change: (list: LayoutList<Key>) => void;
  }>) {
  const t = translatorFor(language);
  const box = useRef<HTMLDivElement>(null);
  /** The new place of what was moved last, for a screen reader. */
  const [told, setTold] = useState("");
  const byKey = new Map(items.map((item) => [item.key, item]));
  const total = list.order.length;
  const move = (key: Key, place: number) => {
    change(moveTo(list, key, place));
    setTold(
      t("design.position", { item: byKey.get(key)?.title ?? "", position: place + 1, total }),
    );
  };
  const { order, grip, slide } = useCarry({
    list: box,
    keys: list.order,
    move,
    close: () => undefined,
  });
  const step = (key: Key, by: -1 | 1) => () => {
    slide();
    move(key, list.order.indexOf(key) + by);
  };
  return (
    <div
      ref={box}
      inert={saving}
      className={`${styles.order} ${shared.narrow} ${shared.lit}`}
      data-pictured={items.some(({ art }) => art !== undefined) ? "" : undefined}
    >
      <List ordered label={label}>
        {order.map((key, place) => {
          const item = byKey.get(key);
          return item === undefined ? null : (
            <PlacedRow
              key={key}
              language={language}
              item={item}
              grip={grip(key)}
              menu={[
                place > 0 && { label: t("design.up"), icon: "arrowUp", select: step(key, -1) },
                place < total - 1 && {
                  label: t("design.down"),
                  icon: "arrowDown",
                  select: step(key, 1),
                },
              ]}
              shown={!list.hidden.includes(key)}
              show={(shown) => change(setShown(list, key, shown, NOTHING))}
            />
          );
        })}
      </List>
      <ScreenReaderOnly>
        <span role="status">{told}</span>
      </ScreenReaderOnly>
    </div>
  );
}
