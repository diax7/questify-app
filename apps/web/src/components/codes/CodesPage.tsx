"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import styles from "#src/components/codes/codes.module.css";
import { CodeSign } from "#src/components/codes/CodeSign.tsx";
import { UnprintedPart } from "#src/components/codes/UnprintedPart.tsx";
import { useCodes, usePrint } from "#src/components/codes/use-codes.ts";
import { Segments } from "#src/components/event/Choices.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi, eventPages } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { nameOfCode, replaceCode, stagesOf, type PrintedCode } from "#src/lib/qr-codes.ts";
import { textFor } from "#src/lib/quests.ts";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { ListToolbar, NoMatch, type ListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** How many codes stand on one sheet of paper. */
type Size = "several" | "single";
const SIZES: readonly Size[] = ["several", "single"];

/** The page's name and its one action: what is on the page goes to the printer, or into a PDF. */
function Head({
  language,
  print,
}: Readonly<{ language: Language; print: (() => void) | undefined }>) {
  const t = useTranslator(language);
  return (
    <PageHeader
      title={t("studio.menu.codes")}
      primaryReads
      primary={
        print && (
          <Button variant="primary" onClick={print}>
            <Icon name="printer" />
            {t("codes.print")}
          </Button>
        )
      }
    />
  );
}

/** Which codes, by their stage and by a search, and how many of them share a sheet. */
function Tools({
  language,
  codes,
  list,
  size,
  resize,
}: Readonly<{
  language: Language;
  codes: readonly PrintedCode[];
  list: ListFilter;
  size: Size;
  resize: (size: Size) => void;
}>) {
  const t = useTranslator(language);
  const stages = stagesOf(codes).map(({ id, name, count }) => ({
    key: id,
    label: textFor(name, language),
    count,
  }));
  return (
    <div className={styles.line}>
      <ListToolbar
        language={language}
        list={list}
        total={codes.length}
        oneChoice
        filters={
          stages.length < 2
            ? []
            : [{ key: "all", label: t("studio.list.all"), count: codes.length }, ...stages]
        }
        action={
          <Segments
            legend={<ScreenReaderOnly>{t("codes.size")}</ScreenReaderOnly>}
            options={SIZES.map((value) => ({ value, label: t(`editors.codes.${value}`) }))}
            value={size}
            disabled={false}
            change={resize}
          />
        }
      />
    </div>
  );
}

/** No code yet: they come with the quests that are scanned. */
function Nothing({ place, over }: Readonly<{ place: Place; over: boolean }>) {
  const t = useTranslator(place.language);
  return (
    <StateView
      art="quest-scan"
      title={t("studio.empty.codes")}
      action={
        over ? undefined : (
          <ButtonLink changes href={`${eventPages(place)}/quests?new=1`}>
            {t("studio.empty.codes.action")}
          </ButtonLink>
        )
      }
    />
  );
}

/** Asks, and makes a code new: from then on every print of the old one is refused (FR-1711). */
function useReplacing(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const { ask, dialog } = useConfirmation(language);
  const { change } = useChange(language, eventApi(place));
  const replace = (code: PrintedCode) =>
    ask({
      title: t("editors.codes.replaceTitle", { name: nameOfCode(code, language) }),
      body: t("codes.regenerateBody"),
      confirmLabel: t("editors.codes.replace"),
      tone: "danger",
      run: () => change(replaceCode(code), t("codes.regenerated")),
    });
  return { replace, dialog };
}

/** What goes to the printer: the signs, as many to a sheet as chosen. */
function Sheet({
  place,
  codes,
  size,
  over,
  printing: { alone, print },
}: Readonly<{
  place: Place;
  codes: readonly PrintedCode[];
  size: Size;
  over: boolean;
  printing: ReturnType<typeof usePrint>;
}>) {
  const { language } = place;
  const t = useTranslator(language);
  const { replace, dialog } = useReplacing(place);
  return (
    <>
      <ul className={styles.sheet} data-size={size} aria-label={t("studio.menu.codes")}>
        {codes.map((code) => (
          <CodeSign
            key={code.id}
            language={language}
            code={code}
            alone={code.id === alone}
            print={() => print(code.id)}
            replace={over ? undefined : () => replace(code)}
          />
        ))}
      </ul>
      {dialog}
    </>
  );
}

/**
 * The event's printed codes (FR-305, FR-1711, OD-34): every quest's, every passport step's and every hidden stage's secret
 * one, each as the sign it is printed as. What a stage and a search leave on the page is what goes to the printer. A scan
 * quest without a sign stands under them, with where it is scanned: every one of them is found on this page.
 */
export function CodesPage(place: Place) {
  const { language } = place;
  const over = useStage().stage === "over";
  const { read, list, codes, found, unprinted } = useCodes(place);
  const [size, resize] = useState<Size>("several");
  const printing = usePrint();
  const none = found.length === 0;
  return (
    <div className={styles.page}>
      <Stack>
        <Head language={language} print={none ? undefined : () => printing.print(null)} />
        <Awaited language={language} read={read}>
          {codes.length === 0 ? (
            <Nothing place={place} over={over} />
          ) : (
            <Tools language={language} codes={codes} list={list} size={size} resize={resize} />
          )}
          {codes.length > 0 && none && unprinted.length === 0 ? (
            <NoMatch language={language} list={list} />
          ) : null}
          {none ? null : (
            <Sheet place={place} codes={found} size={size} over={over} printing={printing} />
          )}
          {unprinted.length === 0 ? null : (
            <UnprintedPart place={place} quests={unprinted} over={over} />
          )}
        </Awaited>
      </Stack>
    </div>
  );
}
