"use client";

import { IMAGE_UPLOAD_TYPES, formatNumber, type Language, type TeamMap } from "@questify/shared";
import { useRef, type ReactNode } from "react";
import { useImageUpload, useImagesOn } from "#src/components/ImageField.tsx";
import styles from "#src/components/maps/maps.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { mapName } from "#src/lib/maps.ts";
import { Button } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";

/** Whether the list of the pins is open, and what opens and closes it; `byKeys` when the keyboard did it. */
export type PinsListed = Readonly<{
  listed: boolean;
  list: (open: boolean, byKeys: boolean) => void;
}>;

/** How many pins the map has: a press opens the list of their names. */
function PinCount({
  language,
  count,
  pins: { listed, list },
}: Readonly<{ language: Language; count: number; pins: PinsListed }>) {
  const t = useTranslator(language);
  const words = (
    <span>
      {t("maps.page.pins")} <bdi className={styles.number}>{formatNumber(count, language)}</bdi>
    </span>
  );
  return count === 0 ? (
    <span className={styles.count}>{words}</span>
  ) : (
    <button
      type="button"
      className={styles.count}
      data-count=""
      aria-expanded={listed}
      onClick={(event) => list(!listed, event.detail === 0)}
    >
      {words}
      <Icon name="chevron" mirror={false} />
    </button>
  );
}

type Change = (image: string | null) => void;

/** Sends another picture for the map, in place: what asks for the file, and how that goes. */
function usePicture(language: Language, change: Change) {
  const t = useTranslator(language);
  const input = useRef<HTMLInputElement>(null);
  const { busy, problem, pick } = useImageUpload(language, "map", change);
  return {
    busy,
    problem,
    ask: () => input.current?.click(),
    file: (
      <input
        ref={input}
        aria-label={t("image.map")}
        type="file"
        accept={IMAGE_UPLOAD_TYPES.join(",")}
        hidden
        disabled={busy}
        onChange={(event) => {
          void pick(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
    ),
  };
}

/** A map without a picture shows the way to one; of another one it says when it is on its way. */
function Sending({
  language,
  bare,
  picture: { busy, ask, file },
}: Readonly<{ language: Language; bare: boolean; picture: ReturnType<typeof usePicture> }>) {
  const t = useTranslator(language);
  const sending = busy ? t("image.uploading") : null;
  return (
    <>
      {file}
      {bare ? (
        <Button changes disabled={busy} aria-busy={busy} onClick={ask}>
          {sending ?? t("image.choose")}
        </Button>
      ) : (
        <span role="status">{sending}</span>
      )}
    </>
  );
}

type Menu = (map: TeamMap, replace: (() => void) | undefined) => MenuItems;

/** Behind a map that can be changed: its picture, and everything else that can be done with it. */
function Changes({
  language,
  map,
  menuOf,
  change,
}: Readonly<{ language: Language; map: TeamMap; menuOf: Menu; change: Change }>) {
  const on = useImagesOn();
  const picture = usePicture(language, change);
  const { busy, problem, ask } = picture;
  return (
    <>
      {on ? <Sending language={language} bare={map.image == null} picture={picture} /> : null}
      <span className={styles.end}>
        <RowMenu
          language={language}
          title={mapName(map, language)}
          items={menuOf(map, on && !busy ? ask : undefined)}
        />
      </span>
      {problem === null ? null : (
        <div className={styles.problem}>
          <Notice role="alert" tone="danger">
            {problem}
          </Notice>
        </div>
      )}
    </>
  );
}

/** Over a map: its name, its pins by their number, one more pin, and everything else that can be done with it. */
export function MapBand({
  language,
  map,
  named,
  pins,
  menuOf,
  change,
  children,
}: Readonly<{
  language: Language;
  map: TeamMap;
  /** A tab over it says its name already. */
  named: boolean;
  pins: PinsListed;
  menuOf: Menu;
  /** Left out for an event that is only read. */
  change: Change | undefined;
  /** What adds a pin. */
  children: ReactNode;
}>) {
  return (
    <div className={styles.band}>
      <h2 data-named={named ? "" : undefined}>
        <bdi>{mapName(map, language)}</bdi>
      </h2>
      <PinCount language={language} count={map.pins.length} pins={pins} />
      {children}
      {change === undefined ? null : (
        <Changes language={language} map={map} menuOf={menuOf} change={change} />
      )}
    </div>
  );
}
