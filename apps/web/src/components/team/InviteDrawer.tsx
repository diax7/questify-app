"use client";

import type { Language } from "@questify/shared";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { EventsField } from "#src/components/team/EventsField.tsx";
import type { TeamEvents } from "#src/components/team/use-team.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { EMAIL_MAX } from "#src/lib/operators.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { inviteBody, inviteProblems, type InviteField, type InviteTyped } from "#src/lib/team.ts";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";

/** What the API can have against an address, which is said under it. */
const ABOUT_EMAIL = new Set(["already_member", "invite_self"]);

/** Asks somebody by email to join the team as an editor (FR-1012), of all events or of chosen ones. */
export function InviteDrawer({
  language,
  api,
  events,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  events: TeamEvents;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const form = useTyped<InviteTyped, InviteField>(
    () => ({ email: "", scope: null }),
    (typed) => inviteProblems(typed, events.list),
  );
  const { typed, set, shows, leave } = form;
  const { busy, taken, save } = useSteps(language, api, done, (body) => {
    if (!ABOUT_EMAIL.has(errorCodeOf(body) ?? "")) {
      return undefined;
    }
    form.refuse("email", describeProblem(body, language, t).text);
    return null;
  });
  const steps = async (send: SendStep) => {
    const payload = inviteBody(typed, events.list, language);
    const answer = await send({ method: "POST", path: "/invites", payload });
    return answer === null ? null : t("staff.inviteSent");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const missing = shows("email", typed.email.trim() === "");
  return (
    <FormDrawer
      language={language}
      title={t("staff.inviteEditor")}
      needs={events.read}
      action={t("staff.sendInvite")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <Field
        label={t("staff.email")}
        info={infoTip(t, "staff.inviteEditorHint")}
        error={missing ? t("liveOps.emailWrong") : form.refusal("email")}
      >
        <Input
          type="email"
          dir="ltr"
          autoComplete="off"
          maxLength={EMAIL_MAX}
          value={typed.email}
          disabled={busy}
          onBlur={leave("email")}
          onChange={({ target }) => set({ email: target.value })}
        />
      </Field>
      <EventsField
        language={language}
        events={events.list}
        value={typed.scope}
        wrong={shows("scope", true)}
        disabled={busy}
        change={(scope) => set({ scope })}
      />
    </FormDrawer>
  );
}
