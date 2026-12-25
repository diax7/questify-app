"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { JoinForm } from "#src/components/joining/RuleDrawers.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  guestLines,
  LINES_PER_UPLOAD,
  linesToFix,
  TAG_LENGTH,
  type GuestsAdded,
} from "#src/lib/guests.ts";
import { Field, Input, Textarea } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** What an upload did, in one message. */
function useAddedText(language: Language) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  return ({ added, existing, tagged }: GuestsAdded): string =>
    [
      t("guests.result", { added: number(added), existing: number(existing) }),
      tagged === 0 ? "" : t("guests.tagged", { count: number(tagged) }),
    ]
      .filter((part) => part !== "")
      .join(" ");
}

type Typed = Readonly<{ text: string; tag: string }>;

/**
 * Invites people by number or email (FR-132), as many as are pasted, with one tag for all of them when the organizer wants
 * to keep something for that group (ADR-172). What is neither a number nor an email stays in the box to be corrected.
 */
export function GuestsDrawer({ language, api, close, done }: Omit<JoinForm, "setup">) {
  const t = useTranslator(language);
  const { say } = useToast();
  const says = useAddedText(language);
  const form = useTyped<Typed, "text">(
    () => ({ text: "", tag: "" }),
    ({ text }) => {
      const { length } = guestLines(text);
      return length === 0 || length > LINES_PER_UPLOAD ? ["text"] : [];
    },
  );
  const { typed, set } = form;
  const lines = guestLines(typed.text);
  const { busy, taken, save } = useSteps(language, api, done);
  const steps = async (send: SendStep) => {
    const tag = typed.tag.trim();
    const payload = { lines, ...(tag === "" ? {} : { tag }) };
    const answer = await send({ method: "POST", path: "/join/guests", payload });
    if (answer === null) {
      return null;
    }
    const added = answer.body as GuestsAdded;
    const { length } = added.invalid;
    if (length === 0) {
      return says(added);
    }
    say(says(added));
    set({ text: linesToFix(lines, added) });
    form.refuse("text", t("office.notAdded", { count: formatNumber(length, language) }));
    return null;
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const wrong =
    lines.length === 0
      ? t("office.writeGuests")
      : t("guests.tooMany", { max: formatNumber(LINES_PER_UPLOAD, language) });
  return (
    <FormDrawer
      language={language}
      title={t("studio.do.guests")}
      action={t("guests.add")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <Field
        label={t("guests.paste")}
        error={form.refusal("text") ?? (form.shows("text", lines.length === 0) ? wrong : undefined)}
      >
        <Textarea
          dir="ltr"
          rows={9}
          autoComplete="off"
          spellCheck={false}
          value={typed.text}
          disabled={busy}
          onBlur={form.leave("text")}
          onChange={({ target }) => set({ text: target.value })}
        />
      </Field>
      <Field label={t("guests.tag")} info={infoTip(t, "guests.tagHint")}>
        <Input
          dir="auto"
          autoComplete="off"
          maxLength={TAG_LENGTH}
          value={typed.tag}
          disabled={busy}
          onChange={({ target }) => set({ tag: target.value })}
        />
      </Field>
    </FormDrawer>
  );
}
