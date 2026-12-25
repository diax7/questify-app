"use client";

import type { Language } from "@questify/shared";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { useHandOver } from "#src/components/team/use-hand-over.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { EMAIL_MAX, isEmail } from "#src/lib/operators.ts";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";

/** The next owner by their address, when they are not on the team: whoever had an event built for them (FR-1723). */
export function OwnerDrawer({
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
  const form = useTyped<Readonly<{ email: string }>, "email">(
    () => ({ email: "" }),
    ({ email }) => (isEmail(email) ? [] : ["email"]),
  );
  const { busy, sent, handOver, dialogs } = useHandOver(language, api, done);
  const { email } = form.typed;
  const send = (sheet: HTMLFormElement) => {
    form.send();
    if (form.right) {
      handOver(email.trim());
    } else {
      focusFirst(sheet);
    }
  };
  return (
    <>
      <FormDrawer
        language={language}
        title={t("staff.transferTitle")}
        action={t("staff.sendOwnerInvite")}
        busy={busy}
        unsaved={form.dirty && !sent}
        close={close}
        send={send}
      >
        <Field
          label={t("staff.email")}
          info={infoTip(t, "staff.transferHint")}
          error={form.shows("email", email.trim() === "") ? t("liveOps.emailWrong") : undefined}
        >
          <Input
            type="email"
            dir="ltr"
            autoComplete="off"
            maxLength={EMAIL_MAX}
            value={email}
            disabled={busy}
            onBlur={form.leave("email")}
            onChange={({ target }) => form.set({ email: target.value })}
          />
        </Field>
      </FormDrawer>
      {dialogs}
    </>
  );
}
