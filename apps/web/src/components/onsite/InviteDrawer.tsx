"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useRef, useState } from "react";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { wholeNumber } from "#src/lib/awards.ts";
import {
  BATCH_MOST,
  CODE_NAME_MAX,
  EMAIL_MAX,
  PRESETS,
  inviteBody,
  isEmail,
  madeIds,
  presetKey,
  type InviteKind,
  type Preset,
} from "#src/lib/operators.ts";
import { Field, FieldGroup, Input, Radio, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

const KINDS = ["personal", "batch", "email"] as const satisfies readonly InviteKind[];

type Name = "label" | "count" | "email";
/** The fields each way of adding somebody asks for. */
const ASKS: Readonly<Record<InviteKind, readonly Name[]>> = {
  personal: ["label"],
  batch: ["label", "count"],
  email: ["email"],
};

/** What is typed in the form, and what is wrong with it once that may be said. */
function useInvite(language: Language) {
  const t = useTranslator(language);
  const [kind, setKind] = useState<InviteKind>("personal");
  const [typed, setTyped] = useState<Readonly<Record<Name, string>>>({
    label: "",
    count: "10",
    email: "",
  });
  const [preset, setPreset] = useState<Preset>("full");
  const checked = useChecked<Name>();
  const count = wholeNumber(typed.count, BATCH_MOST);
  const wrong: Readonly<Record<Name, string | undefined>> = {
    label: typed.label.trim() === "" ? t("liveOps.nameMissing") : undefined,
    count:
      count === undefined
        ? t("liveOps.numberWrong", { max: formatNumber(BATCH_MOST, language) })
        : undefined,
    email: isEmail(typed.email) ? undefined : t("liveOps.emailWrong"),
  };
  return {
    kind,
    setKind,
    preset,
    setPreset,
    checked,
    /** What an input of the form needs to know about its field. */
    field: (name: Name) => ({
      value: typed[name],
      onBlur: checked.leave(name),
      onChange: ({ target }: Readonly<{ target: { value: string } }>) =>
        setTyped((before) => ({ ...before, [name]: target.value })),
    }),
    says: (name: Name) => (checked.says(name, typed[name].trim() === "") ? wrong[name] : undefined),
    ready: ASKS[kind].every((name) => wrong[name] === undefined)
      ? inviteBody({ kind, ...typed, count: count ?? 1, preset }, language)
      : null,
    dirty: typed.label.trim() !== "" || typed.email.trim() !== "",
  };
}

/** The fields of the way that was chosen: a name for a code, and how many, or an address for an invite. */
function InviteFields({
  language,
  form,
  disabled,
}: Readonly<{ language: Language; form: ReturnType<typeof useInvite>; disabled: boolean }>) {
  const t = useTranslator(language);
  const { kind, field, says } = form;
  if (kind === "email") {
    return (
      <Field label={t("operators.email")} error={says("email")}>
        <Input
          {...field("email")}
          type="email"
          dir="ltr"
          maxLength={EMAIL_MAX}
          autoComplete="off"
          disabled={disabled}
        />
      </Field>
    );
  }
  return (
    <>
      <Field label={t("operators.label")} error={says("label")}>
        <Input
          {...field("label")}
          dir="auto"
          maxLength={CODE_NAME_MAX}
          autoComplete="off"
          disabled={disabled}
        />
      </Field>
      {kind === "batch" ? (
        <Field label={t("operators.count")} error={says("count")}>
          <Input
            {...field("count")}
            dir="ltr"
            inputMode="numeric"
            maxLength={3}
            autoComplete="off"
            disabled={disabled}
          />
        </Field>
      ) : null}
    </>
  );
}

/**
 * Somebody new for the stations (FR-902 to FR-904, FR-1720): a code for one person, a batch of codes, or an invite by
 * email, each with a set of permissions. `made` hears the ids of the codes, which the page then shows; `sent` what to
 * say about an email.
 */
export function InviteDrawer({
  language,
  api,
  close,
  made,
  sent,
}: Readonly<{
  language: Language;
  api: string;
  close: () => void;
  made: (ids: readonly string[]) => void;
  sent: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const form = useInvite(language);
  const { kind, ready, preset } = form;
  const ids = useRef<readonly string[]>([]);
  const { busy, taken, decide } = useDecision(language, api, (says) =>
    kind === "email" ? sent(says) : made(ids.current),
  );
  const send = async (sheet: HTMLFormElement) => {
    form.checked.send();
    const added =
      ready !== null &&
      (await decide({ method: "POST", path: "/operators/invites", payload: ready }, (answer) => {
        ids.current = madeIds(answer);
        return t("operators.sent");
      }));
    if (!added) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("operators.newTitle")}
      action={t(kind === "email" ? "staff.sendInvite" : "operators.create")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <FieldGroup legend={t("operators.kind")} layout="choices" disabled={busy}>
        {KINDS.map((one) => (
          <Radio
            key={one}
            name="invite-kind"
            checked={kind === one}
            onChange={() => form.setKind(one)}
            label={t(`operators.kind.${one}`)}
          />
        ))}
      </FieldGroup>
      <InviteFields language={language} form={form} disabled={busy} />
      <Field label={t("operators.preset")}>
        <Select
          value={preset}
          disabled={busy}
          onChange={({ target }) => {
            form.setPreset(PRESETS.find((one) => one === target.value) ?? "full");
          }}
        >
          {PRESETS.map((one) => (
            <option key={one} value={one}>
              {t(presetKey(one))}
            </option>
          ))}
        </Select>
      </Field>
    </FormDrawer>
  );
}
