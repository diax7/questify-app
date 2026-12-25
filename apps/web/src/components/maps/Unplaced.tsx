"use client";

import { amenityKey, formatNumber, type TeamSponsor } from "@questify/shared";
import { useId, useRef, useState, type CSSProperties, type RefObject } from "react";
import { flushSync } from "react-dom";
import styles from "#src/components/maps/maps.module.css";
import { PinSign } from "#src/components/maps/PinSign.tsx";
import { useWholeRows, type Cut } from "#src/components/maps/use-whole-rows.ts";
import { signOf } from "#src/lib/map-signs.ts";
import { SERVICES, type Unplaced } from "#src/lib/map-unplaced.ts";
import { pinName, type Naming } from "#src/lib/pin-form.ts";
import { Icon } from "#src/ui/Icon.tsx";

type Taking = Readonly<{
  naming: Naming;
  sponsors: readonly TeamSponsor[];
  /** What somebody has in the hand now. */
  taken: string | undefined;
  /** Takes it into the hand, or lays it back. */
  take: (thing: Unplaced) => void;
}>;

/** One thing that can be put on the map, with its sign: a press takes it into the hand, another lays it back. */
function Thing({
  thing,
  look,
  beyond = false,
  taking: { naming, sponsors, taken, take },
}: Readonly<{
  thing: Unplaced;
  look: "row" | "tile";
  /** The list ends before it. */
  beyond?: boolean;
  taking: Taking;
}>) {
  const { language, t } = naming;
  const { key, pin } = thing;
  const name = look === "tile" ? t(amenityKey(pin.amenity)) : pinName(pin, naming);
  const held = key === taken;
  return (
    <li inert={beyond}>
      <button
        type="button"
        className={styles.thing}
        data-from={key}
        aria-label={t("program.map.put", { name })}
        aria-pressed={held}
        onClick={() => take(thing)}
      >
        <PinSign language={language} sign={signOf(pin, sponsors)} />
        <span className={styles.thingName} dir="auto">
          {name}
        </span>
        {look === "row" ? <Icon name={held ? "close" : "plus"} /> : null}
      </button>
    </li>
  );
}

/** What has no pin yet, by its number: as many whole rows as there is room for, and a button for the others. */
function Missing({
  things,
  list,
  cut,
  open,
  taking,
}: Readonly<{
  things: readonly Unplaced[];
  list: RefObject<HTMLUListElement | null>;
  /** Null while every row shows. */
  cut: Cut | null;
  open: () => void;
  taking: Taking;
}>) {
  const { language, t } = taking.naming;
  const id = useId();
  const beyond = cut === null ? 0 : things.length - cut.rows;
  return (
    <section className={styles.things} aria-labelledby={id}>
      <h3 id={id}>
        {t("program.map.unplaced")}{" "}
        <bdi className={styles.number}>{formatNumber(things.length, language)}</bdi>
      </h3>
      <ul
        ref={list}
        className={styles.rows}
        data-cut={cut === null ? undefined : ""}
        style={{ "--height": `${cut === null ? 0 : cut.height}px` } as CSSProperties}
      >
        {things.map((thing, at) => (
          <Thing
            key={thing.key}
            thing={thing}
            look="row"
            beyond={cut !== null && at >= cut.rows}
            taking={taking}
          />
        ))}
      </ul>
      {beyond <= 0 ? null : (
        <button type="button" className={styles.more} onClick={open}>
          {t("program.map.more", { count: formatNumber(beyond, language) })}
          <Icon name="chevron" mirror={false} />
        </button>
      )}
    </section>
  );
}

/** Beside the map: what the event has and its maps do not show yet, and the services. */
export function UnplacedList({
  things,
  ...taking
}: Taking & Readonly<{ things: readonly Unplaced[] }>) {
  const { t } = taking.naming;
  const id = useId();
  const column = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const under = useRef<HTMLElement>(null);
  const [opened, setOpened] = useState(false);
  const cut = useWholeRows({ column, list, under }, things.length, opened);
  /** The first of the rows that come out takes the focus of the button that goes. */
  const open = () => {
    const first = cut === null ? 0 : cut.rows;
    flushSync(() => setOpened(true));
    list.current?.children[first]?.querySelector("button")?.focus();
  };
  return (
    <div ref={column} className={styles.beside}>
      {things.length === 0 ? null : (
        <Missing things={things} list={list} cut={cut} open={open} taking={taking} />
      )}
      <section ref={under} className={styles.services} aria-labelledby={id}>
        <h3 id={id}>{t("program.map.services")}</h3>
        <ul className={styles.tiles}>
          {SERVICES.map((thing) => (
            <Thing key={thing.key} thing={thing} look="tile" taking={taking} />
          ))}
        </ul>
      </section>
    </div>
  );
}
