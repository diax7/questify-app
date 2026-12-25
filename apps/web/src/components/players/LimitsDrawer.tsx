"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState } from "react";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import type { Needed } from "#src/components/organizer/Awaited.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { CAPS_MOST, wholeNumber, type Caps } from "#src/lib/awards.ts";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";

type Limit = keyof Caps;

const LIMITS = [
  { name: "each", label: "awards.capEach" },
  { name: "day", label: "awards.capDay" },
] as const satisfies readonly Readonly<{ name: Limit; label: string }>[];

/** The two limits as they are typed over those that are saved. */
function useLimits(language: Language, caps: Caps) {
  const t = useTranslator(language);
  const [typed, setTyped] = useState<Readonly<Partial<Record<Limit, string>>>>({});
  const checked = useChecked<Limit>();
  const text = (name: Limit) => typed[name] ?? String(caps[name]);
  const each = wholeNumber(text("each"), CAPS_MOST.each);
  const day = wholeNumber(text("day"), CAPS_MOST.day);
  const wrong = (name: Limit): string | undefined => {
    if ((name === "each" ? each : day) === undefined) {
      return t("liveOps.numberWrong", { max: formatNumber(CAPS_MOST[name], language) });
    }
    return name === "day" && Number(day) < Number(each) ? t("awards.capsInvalid") : undefined;
  };
  const fine = LIMITS.every(({ name }) => wrong(name) === undefined);
  return {
    text,
    type: (name: Limit, value: string) => setTyped((before) => ({ ...before, [name]: value })),
    leave: checked.leave,
    send: checked.send,
    says: (name: Limit) => (checked.says(name, text(name).trim() === "") ? wrong(name) : undefined),
    ready: fine ? { each, day } : null,
    changed: LIMITS.some(({ name }) => text(name).trim() !== String(caps[name])),
  };
}

const NOT_READ: Caps = { each: 0, day: 0 };

/** The most the team may give one person, at once and in a day (FR-310). The owner sets it and is not held to it. */
export function LimitsDrawer({
  language,
  api,
  caps,
  needs,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  /** The limits now; undefined until they were read. */
  caps: Caps | undefined;
  needs: Needed;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const limits = useLimits(language, caps ?? NOT_READ);
  const { busy, taken, decide } = useDecision(language, api, done);
  const send = async (sheet: HTMLFormElement) => {
    limits.send();
    const says = t("studio.toast.saved");
    if (
      limits.ready === null ||
      !(await decide({ method: "PUT", path: "/award-caps", payload: limits.ready }, says))
    ) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("awards.caps")}
      needs={needs}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={limits.changed && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      {LIMITS.map(({ name, label }) => (
        <Field
          key={name}
          label={t(label)}
          info={name === "each" ? infoTip(t, "awards.capsHelp") : undefined}
          error={limits.says(name)}
        >
          <Input
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            maxLength={7}
            value={limits.text(name)}
            disabled={busy}
            onBlur={limits.leave(name)}
            onChange={(typed) => limits.type(name, typed.target.value)}
          />
        </Field>
      ))}
    </FormDrawer>
  );
}
