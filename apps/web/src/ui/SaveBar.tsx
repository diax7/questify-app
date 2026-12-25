"use client";

import type { Language, MessageKey } from "@questify/shared";
import { useContext, useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { DraftGuard } from "#src/components/DraftGuard.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Translate } from "#src/lib/language.ts";
import { useOnline } from "#src/lib/use-online.ts";
import { useHeldEdits } from "#src/lib/use-leave-guard.ts";
import { UnsavedHost, useReportUnsaved } from "#src/lib/use-unsaved.ts";
import { Button } from "#src/ui/Button.tsx";
import { Outcome, toldBy } from "#src/ui/Outcome.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import styles from "#src/ui/overlay.module.css";

type Props = Readonly<{
  language: Language;
  /** Whether the form holds edits the server does not have. */
  unsaved: boolean;
  saving?: boolean;
  /** When the server last confirmed a save on this visit. */
  savedAt?: Date | null;
  /** The event is live, so a save reaches players at once: "Save for players". */
  live?: boolean;
  /** Another word for the button: "Add", "Create". */
  label?: string;
  /** A form for something new: the bar is there from the start, not only after the first edit. */
  always?: boolean;
  /** What a save is about to do, where that is not plain to see: what becomes what, and for whom. */
  outcome?: ReactNode;
  /** Puts the last saved values back; without it there is no Discard. */
  discard?: () => void;
  /** What the button does; without it, the button submits the form it stands in. */
  save?: () => void;
  /** The paths of sister pages that edit the same draft: going from one to the other asks nothing. */
  across?: readonly string[];
}>;

const clock = (time: Date): string =>
  `${String(time.getHours()).padStart(2, "0")}:${String(time.getMinutes()).padStart(2, "0")}`;

/** Why nothing can be saved right now, in one or two words; null while it can. */
function useHindrance(): MessageKey | null {
  const online = useOnline();
  const readOnly = useReadOnly();
  return readOnly ? "studio.state.readOnly" : online ? null : "state.offline";
}

/** What the bar says about the edits, in one or two words. */
function standingOf(props: Props, t: Translate, hindrance: MessageKey | null): string | null {
  if (props.saving === true) {
    return t("studio.save.saving");
  }
  if (props.unsaved) {
    return t(hindrance ?? "studio.save.unsaved");
  }
  return props.savedAt === null || props.savedAt === undefined
    ? null
    : t("studio.save.savedAt", { time: clock(props.savedAt) });
}

/**
 * Asks before edits are lost: the drawer the form is in does it, or else a guard on the page. While a save is on its way
 * nothing is asked, but the page still holds the edits: the session may have ended, and then they are only here.
 */
function UnsavedGuard({ language, unsaved, saving = false, across }: Props) {
  const drawer = useContext(UnsavedHost);
  const dirty = unsaved && !saving;
  useHeldEdits(unsaved);
  useReportUnsaved(drawer, useId(), dirty);
  return drawer === undefined ? (
    <DraftGuard language={language} dirty={dirty} across={across} />
  ) : null;
}

/** The title of what is on top now: an open drawer's, or else the page's. */
const titleOnTop = (): HTMLElement | null =>
  [...document.querySelectorAll("dialog[open]")].at(-1)?.querySelector("h2") ??
  document.querySelector<HTMLElement>("main h1");

/**
 * The focus outlives a press in the bar: a button that waits for the server lets go of it, and one that goes with the bar
 * takes it along. It comes back to Save, or goes to the title once there is nothing to save any more.
 */
function useFocusKept(shown: boolean, saving: boolean): RefObject<HTMLButtonElement | null> {
  const button = useRef<HTMLButtonElement>(null);
  const before = useRef({ shown, saving });
  useEffect(() => {
    const was = before.current;
    before.current = { shown, saving };
    const gone = was.shown && !shown;
    const answered = was.saving && !saving;
    const next = gone ? titleOnTop() : answered ? button.current : null;
    if (document.activeElement === document.body) next?.focus({ preventScroll: true });
  }, [shown, saving]);
  return button;
}

/** The button of the bar. Without a `save` of its own it submits the form the bar stands in. */
function SaveButton({
  language,
  unsaved,
  saving,
  live,
  label,
  always,
  save,
  button,
  told,
}: Props &
  Readonly<{ button: RefObject<HTMLButtonElement | null>; told: ReturnType<typeof toldBy> }>) {
  const t = useTranslator(language);
  const hindered = useHindrance() !== null;
  const something = unsaved || always === true;
  return (
    <Button
      ref={button}
      variant="primary"
      type={save === undefined ? "submit" : "button"}
      disabled={saving === true || hindered || !something}
      aria-busy={saving === true}
      onClick={save}
      {...told}
    >
      {label ?? t(live === true ? "studio.save.forPlayers" : "studio.save.save")}
    </Button>
  );
}

/**
 * The end of a form: what is unsaved, Discard and Save. It sticks to the bottom edge while something is unsaved, so the
 * button is always in sight, and is gone while there is nothing to save. One for each page or drawer. It brings the guard
 * with it: leaving with unsaved edits asks first (the drawer asks, when the form is in one). Say how the save went with
 * `useToast`, and mark the fields that were refused with `focusFirst`.
 */
export function SaveBar(props: Props) {
  const { language, unsaved, discard, outcome } = props;
  const t = useTranslator(language);
  const saving = props.saving === true;
  const standing = standingOf(props, t, useHindrance());
  const shown = unsaved || saving || props.always === true;
  const button = useFocusKept(shown, saving);
  const id = useId();
  const guard = <UnsavedGuard {...props} />;
  if (!shown) {
    return (
      <>
        {standing === null ? null : <p className={styles.saved}>{standing}</p>}
        {guard}
      </>
    );
  }
  return (
    <div className={styles.saveBar}>
      <Outcome id={id}>{outcome}</Outcome>
      <p role="status" className={styles.standing}>
        {standing}
      </p>
      {discard !== undefined && unsaved ? (
        <Button variant="quiet" disabled={saving} onClick={discard}>
          {t("studio.save.discard")}
        </Button>
      ) : null}
      <SaveButton {...props} button={button} told={toldBy(id, outcome)} />
      {guard}
    </div>
  );
}
