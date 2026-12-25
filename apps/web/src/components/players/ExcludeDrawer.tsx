"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { EXCLUSION_KINDS, refusedValue, type ExclusionKind } from "#src/lib/exclusions.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { Field, FieldGroup, Input, Radio } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

/** The most characters the API takes. */
const VALUE_MAX = 260;

export const KIND_WORD = {
  phone: "exclusions.phone",
  email_domain: "exclusions.domain",
} as const;

const EXAMPLE = { phone: "05XXXXXXXX", email_domain: "company.com" } as const;

/** Somebody the ranking leaves out: a mobile number, or everybody with an email at one domain. */
export function ExcludeDrawer({
  language,
  api,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const [kind, setKind] = useState<ExclusionKind>("phone");
  const [value, setValue] = useState("");
  const [wrong, setWrong] = useState<string | undefined>(undefined);
  const { busy, taken, decide } = useDecision(language, api, done, "", (body) => {
    if (!refusedValue(body)) {
      return undefined;
    }
    setWrong(describeProblem(body, language, t).text);
    return null;
  });
  const send = async (sheet: HTMLFormElement) => {
    const typed = value.trim();
    if (typed === "") {
      setWrong(t(kind === "phone" ? "liveOps.phoneMissing" : "liveOps.domainMissing"));
      focusFirst(sheet);
      return;
    }
    const added = await decide(
      { method: "POST", path: "/exclusions", payload: { kind, value: typed } },
      t("studio.toast.saved"),
    );
    if (!added) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("exclusions.title")}
      action={t("exclusions.add")}
      busy={busy}
      unsaved={value.trim() !== "" && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <FieldGroup legend={t("exclusions.kind")} layout="choices" disabled={busy}>
        {EXCLUSION_KINDS.map((one) => (
          <Radio
            key={one}
            name="exclusion-kind"
            checked={kind === one}
            onChange={() => {
              setKind(one);
              setWrong(undefined);
            }}
            label={t(KIND_WORD[one])}
          />
        ))}
      </FieldGroup>
      <Field label={t(KIND_WORD[kind])} error={wrong}>
        <Input
          dir="ltr"
          inputMode={kind === "phone" ? "tel" : "url"}
          maxLength={VALUE_MAX}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={EXAMPLE[kind]}
          value={value}
          disabled={busy}
          onChange={(typed) => {
            setValue(typed.target.value);
            setWrong(undefined);
          }}
        />
      </Field>
    </FormDrawer>
  );
}
