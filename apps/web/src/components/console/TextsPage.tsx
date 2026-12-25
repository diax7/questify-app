"use client";

import { formatNumber, type Language, type MatrixRow } from "@questify/shared";
import { useCallback, useEffect, useRef } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import parts from "#src/components/console/console.module.css";
import { TextEditor } from "#src/components/console/TextEditor.tsx";
import { TextName, TextRows } from "#src/components/console/TextRows.tsx";
import styles from "#src/components/console/texts.module.css";
import { useTab } from "#src/components/console/use-tab.ts";
import {
  useFocusOnRow,
  useFromTheTop,
  useListing,
  useOpenText,
  useTextChange,
} from "#src/components/console/use-texts.ts";
import {
  PLACES,
  PLACE_LABEL,
  elsewhere,
  type Listing,
  type Place,
} from "#src/lib/console-texts.ts";
import { revertBody } from "#src/lib/console-translations.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useChangedTexts } from "#src/lib/use-changed-texts.ts";
import { Button } from "#src/ui/Button.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { ListToolbar, useListFilter, type ListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

type Speaks = Readonly<{ language: Language }>;

/** A place, and how many texts are there as the list is narrowed now. */
function PlaceName({
  language,
  place,
  listing,
}: Speaks & Readonly<{ place: Place; listing: Listing | null }>) {
  return (
    <>
      {translatorFor(language)(PLACE_LABEL[place])}
      {listing === null ? null : (
        <span className={parts.count}>{formatNumber(listing.places[place], language)}</span>
      )}
    </>
  );
}

/** Nothing here fits the search: the way to the place that has most of it, or back to the whole list. */
function NoneHere({
  language,
  listing,
  list,
  show,
}: Speaks & Readonly<{ listing: Listing; list: ListFilter; show: (place: Place) => void }>) {
  const t = translatorFor(language);
  const there = elsewhere(listing.places);
  const clear = <Button onClick={list.clear}>{t("studio.list.clear")}</Button>;
  return (
    <StateView
      art="guide-search"
      title={t("studio.list.noMatch")}
      action={
        there === null ? (
          clear
        ) : (
          <Button onClick={() => show(there)}>
            <PlaceName language={language} place={there} listing={listing} />
          </Button>
        )
      }
      second={there === null ? undefined : clear}
    />
  );
}

/** The rows with the open one among them: at its place, or `first` once the list was narrowed to something else. */
function withOpen(
  rows: readonly MatrixRow[],
  open: MatrixRow | undefined,
  first: boolean,
): readonly MatrixRow[] {
  if (open === undefined || (!first && rows.some(({ key }) => key === open.key))) {
    return rows;
  }
  return [open, ...rows.filter(({ key }) => key !== open.key)];
}

/** The search and the filters, which stay in sight, and the texts of the open place. */
function TextList({
  language,
  read,
  listed: { texts, listing, name },
  list,
  opened: { open, first, show, close, setTyped, guarded },
  turnTo,
}: Speaks &
  Readonly<{
    read: ReturnType<typeof useChangedTexts>;
    listed: Listed;
    list: ListFilter;
    opened: ReturnType<typeof useOpenText>;
    turnTo: (place: Place) => void;
  }>) {
  const t = translatorFor(language);
  const top = useFromTheTop(name);
  const openRow = open === null ? undefined : texts.rows.find(({ key }) => key === open);
  const rows = withOpen(listing.rows, openRow, first);
  const focusOn = useFocusOnRow(rows);
  const leave = (key: string) => {
    close(key);
    focusOn(key);
  };
  const { busy, put } = useTextChange(language, read, leave);
  const latest = useRef(put);
  useEffect(() => {
    latest.current = put;
  });
  const back = useCallback((row: MatrixRow) => void latest.current(row, revertBody(row)), []);
  const edit = useCallback((key: string) => guarded(() => show(key)), [guarded, show]);
  return (
    <div ref={top} className={styles.texts}>
      <div className={styles.tools}>
        <ListToolbar
          language={language}
          list={list}
          total={texts.rows.length}
          filters={[
            { key: "all", label: t("studio.list.all") },
            {
              key: "changed",
              label: t("console.translations.show.changed"),
              count: listing.shows.changed,
            },
            {
              key: "oneLanguage",
              label: t("hq.translations.oneLanguage"),
              count: listing.shows.oneLanguage,
            },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <NoneHere language={language} listing={listing} list={list} show={turnTo} />
      ) : (
        <TextRows
          language={language}
          rows={rows}
          name={name}
          open={open}
          busy={busy}
          edit={edit}
          back={back}
          editor={(row) => (
            <TextEditor
              language={language}
              row={row}
              head={<TextName language={language} row={row} />}
              busy={busy}
              save={(changed, body) => void put(changed, body)}
              cancel={() => guarded(() => leave(row.key))}
              typed={setTyped}
            />
          )}
        />
      )}
    </div>
  );
}

/** The texts once they are read, and what the page shows of them. */
type Listed = {
  [Part in keyof ReturnType<typeof useListing>]: NonNullable<ReturnType<typeof useListing>[Part]>;
};

/**
 * App texts (T-702, FR-1765, FR-1766): every text of the product in Arabic and English, by where it shows, found by what
 * it says or what it is called, and changed in its row. What no phone would show can be read and not changed (Q-380).
 */
export function TextsPage({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useChangedTexts();
  const list = useListFilter();
  const [place, show] = useTab(PLACES);
  const { texts, listing, name } = useListing(
    read.state.kind === "ready" ? read.state.value : null,
    place,
    list,
  );
  const opened = useOpenText(language, name);
  const turnTo = (next: Place) => {
    if (next !== place) {
      opened.guarded(() => {
        opened.close();
        show(next);
      });
    }
  };
  return (
    <Stack>
      <PageHeader
        title={t("console.translations.title")}
        info={infoTip(t, "hq.translations.info")}
      />
      <Tabs
        label={t("hq.translations.place")}
        items={PLACES.map((key) => ({
          key,
          label: <PlaceName language={language} place={key} listing={listing} />,
          current: key === place,
          select: () => turnTo(key),
        }))}
      />
      <Answer language={language} read={read}>
        {() =>
          texts === null || listing === null ? null : (
            <TextList
              language={language}
              read={read}
              listed={{ texts, listing, name }}
              list={list}
              opened={opened}
              turnTo={turnTo}
            />
          )
        }
      </Answer>
      {opened.dialog}
    </Stack>
  );
}
