"use client";

import type { Language } from "@questify/shared";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { EventsField } from "#src/components/team/EventsField.tsx";
import type { TeamEvents } from "#src/components/team/use-team.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { opensSomething, scopeBody, type EventScope, type Member } from "#src/lib/team.ts";
import { focusFirst } from "#src/ui/focus-first.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** The events one editor may open (FR-1724). What they had stays in force until the whole choice is saved. */
export function AccessDrawer({
  language,
  api,
  member,
  events,
  menu,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  member: Member;
  events: TeamEvents;
  menu: MenuItems;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const form = useTyped<Readonly<{ scope: EventScope }>, "scope">(
    () => ({ scope: member.eventScope }),
    ({ scope }) => (opensSomething(scope, events.list) ? [] : ["scope"]),
  );
  const { busy, taken, save } = useSteps(language, api, done);
  const { scope } = form.typed;
  const steps = async (send: SendStep) => {
    const payload = { eventScope: scopeBody(scope, events.list) };
    const answer = await send({ method: "PATCH", path: `/members/${member.id}`, payload });
    return answer === null ? null : t("staff.scopeSaved");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={member.email}
      menu={menu}
      needs={events.read}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <EventsField
        language={language}
        events={events.list}
        value={scope}
        wrong={form.shows("scope", true)}
        disabled={busy}
        change={(next) => form.set({ scope: next })}
      />
    </FormDrawer>
  );
}
