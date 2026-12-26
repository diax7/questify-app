"use client";

import { joinList, type Language, type MatrixRow } from "@questify/shared";
import {
  useEffect,
  useId,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { DraftGuard } from "#src/components/DraftGuard.tsx";
import { TextBox } from "#src/components/console/TextBox.tsx";
import styles from "#src/components/console/texts.module.css";
import { useDraft } from "#src/components/console/use-draft.ts";
import { PLACE_LABEL, placeOf } from "#src/lib/console-texts.ts";
import {
  bodyOf,
  draftOf,
  editedIn,
  reachOf,
  wrongIn,
  type RowBody,
  type RowDraft,
} from "#src/lib/console-translations.ts";
import { otherLanguage, translatorFor } from "#src/lib/language.ts";
import { useHeldEdits } from "#src/lib/use-leave-guard.ts";
import { useOnline } from "#src/lib/use-online.ts";
import { Button } from "#src/ui/Button.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

type Speaks = Readonly<{ language: Language }>;

/** What Save is about to change: where the text shows, in which languages, and when people read it. */
function outcomeOf(language: Language, row: MatrixRow, draft: RowDraft): string | null {
  const t = translatorFor(language);
  const edited = editedIn(row, draft);
  if (edited.length === 0) {
    return null;
  }
  const languages = [language, otherLanguage(language)]
    .filter((code) => edited.includes(code))
    .map((code) => t(`texts.language.${code}`));
  return [
    t(PLACE_LABEL[placeOf(row)]),
    joinList(languages, language),
    t(`hq.translations.reach.${reachOf(row, draft)}`),
  ].join(" · ");
}

/** The end of the open row: what Save is about to change, once something is, and the two ways out. */
function Foot({
  language,
  busy,
  outcome,
  cancel,
}: Speaks & Readonly<{ busy: boolean; outcome: string | null; cancel: () => void }>) {
  const t = translatorFor(language);
  const id = useId();
  const online = useOnline();
  return (
    <div className={styles.foot}>
      <p id={id} role="status" className={styles.standing}>
        {busy ? t("studio.save.saving") : online ? outcome : t("state.offline")}
      </p>
      <Button variant="quiet" disabled={busy} onClick={cancel}>
        {t("common.cancel")}
      </Button>
      <Button
        variant="primary"
        type="submit"
        disabled={busy || !online}
        aria-busy={busy}
        aria-describedby={id}
      >
        {t("studio.save.save")}
      </Button>
    </div>
  );
}

/** The row takes the focus with it when it opens: into its first box, behind the last letter. */
function useOpened() {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const box = form.current?.querySelector("textarea");
    box?.focus({ preventScroll: true });
    box?.setSelectionRange(box.value.length, box.value.length);
    form.current?.closest("li")?.scrollIntoView({ block: "nearest" });
  }, []);
  return form;
}

/**
 * A text while it is changed, in the place of its row: the page's own language first, both in one Save. Nothing goes away
 * unasked: `typed` tells the page while the boxes hold something that is not saved.
 */
export function TextEditor({
  language,
  row,
  head,
  busy,
  save,
  cancel,
  typed,
}: Speaks &
  Readonly<{
    row: MatrixRow;
    /** What the text is called, over its boxes. */
    head: ReactNode;
    busy: boolean;
    save: (row: MatrixRow, body: RowBody) => void;
    cancel: () => void;
    typed: (unsaved: boolean) => void;
  }>) {
  const form = useOpened();
  const { draft, put } = useDraft(row, draftOf);
  const outcome = outcomeOf(language, row, draft);
  const unsaved = outcome !== null;
  const wrong = wrongIn(row, draft);
  useHeldEdits(unsaved);
  useEffect(() => {
    typed(unsaved);
    return () => typed(false);
  }, [typed, unsaved]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (wrong.length > 0) {
      focusFirst(form.current ?? undefined);
    } else if (unsaved) {
      save(row, bodyOf(row, draft));
    } else {
      cancel();
    }
  };
  const leave = (pressed: KeyboardEvent) => {
    if (pressed.key === "Escape" && !pressed.defaultPrevented && !busy) {
      pressed.preventDefault();
      cancel();
    }
  };
  return (
    <>
      <form ref={form} className={styles.editor} noValidate onSubmit={submit} onKeyDown={leave}>
        {head}
        <div className={styles.boxes}>
          {[language, otherLanguage(language)].map((code) => (
            <TextBox
              key={code}
              language={language}
              code={code}
              row={row}
              value={draft[code]}
              wrong={wrong.includes(code)}
              busy={busy}
              change={(text) => put({ ...draft, [code]: text })}
            />
          ))}
        </div>
        <Foot language={language} busy={busy} outcome={outcome} cancel={cancel} />
      </form>
      <DraftGuard language={language} dirty={unsaved && !busy} />
    </>
  );
}
