"use client";

import { joinList } from "@questify/shared";
import { useEffect, useId, useRef } from "react";
import styles from "#src/components/maps/maps.module.css";
import { PinSign } from "#src/components/maps/PinSign.tsx";
import { detailsOf, pinsFound, type DrawnPin } from "#src/lib/map-pins.ts";
import type { Naming } from "#src/lib/pin-form.ts";
import { Button } from "#src/ui/Button.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";

/** So much of the row before the chosen one stays in sight over it. */
const PEEK = 20;

/** Brings the chosen row into sight: within its list, and the page no further than it takes. */
function showChosen(list: HTMLElement): void {
  const row = list.querySelector("[data-current]");
  if (row === null) {
    return;
  }
  const [box, line] = [list.getBoundingClientRect(), row.getBoundingClientRect()];
  if (line.top < box.top || line.bottom > box.bottom) {
    list.scrollTop += line.top - box.top - PEEK;
  }
  row.scrollIntoView({ block: "nearest" });
}

/** One pin by its name and what is said about its place; the chosen one can be edited from here. */
function Row({
  naming: { language, t },
  pin: { id, pin, sign, name },
  current,
  choose,
  edit,
}: Readonly<{
  naming: Naming;
  pin: DrawnPin;
  current: boolean;
  choose: (id: string) => void;
  edit: ((id: string) => void) | undefined;
}>) {
  const details = detailsOf(pin, language);
  const said = [name, t(`maps.pin.kind.${pin.kind}`), details].filter((text) => text !== "");
  return (
    <li data-current={current ? "" : undefined}>
      <button
        type="button"
        className={styles.thing}
        aria-label={joinList(said, language)}
        aria-current={current ? "true" : undefined}
        onClick={() => choose(id)}
      >
        <PinSign language={language} sign={sign} />
        <span className={styles.thingName}>
          <bdi>{name}</bdi>
          {details === "" ? null : (
            <small>
              <bdi>{details}</bdi>
            </small>
          )}
        </span>
      </button>
      {current && edit !== undefined ? (
        <Button changes onClick={() => edit(id)}>
          {t("maps.pin.edit")}
          <ScreenReaderOnly>: {name}</ScreenReaderOnly>
        </Button>
      ) : null}
    </li>
  );
}

/** The pins that stand on the map, by their names: whoever is chosen here is lifted there, and the other way round. */
export function PinList({
  naming,
  pins,
  chosen,
  choose,
  edit,
  close,
}: Readonly<{
  naming: Naming;
  pins: readonly DrawnPin[];
  chosen: string | null;
  choose: (id: string) => void;
  /** Left out for an event that is only read. */
  edit: ((id: string) => void) | undefined;
  close: () => void;
}>) {
  const { language, t } = naming;
  const id = useId();
  const rows = useRef<HTMLUListElement>(null);
  const list = useListFilter({ personal: true });
  const shown = pinsFound(pins, list.query);
  const hidden = chosen !== null && shown.every((pin) => pin.id !== chosen);
  useEffect(() => {
    // Chosen on the map while the search shows others: the whole list has its row.
    if (hidden) {
      list.clear();
    }
    // Only another choice starts this, not a search that leaves the chosen one out.
  }, [chosen]);
  useEffect(() => {
    if (rows.current !== null) {
      showChosen(rows.current);
    }
  }, [chosen, list.active]);
  return (
    <section className={styles.placed} aria-labelledby={id}>
      <div className={styles.head}>
        <h3 id={id}>{t("maps.page.pins")}</h3>
        <IconButton icon="close" label={t("common.close")} onClick={close} />
      </div>
      <ListToolbar language={language} list={list} total={pins.length} />
      {shown.length === 0 ? (
        <NoMatch language={language} list={list} />
      ) : (
        <ul ref={rows} className={styles.rows}>
          {shown.map((pin) => (
            <Row
              key={pin.id}
              naming={naming}
              pin={pin}
              current={pin.id === chosen}
              choose={choose}
              edit={edit}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
