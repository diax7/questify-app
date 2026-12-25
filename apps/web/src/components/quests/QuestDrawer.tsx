"use client";

import type { Language } from "@questify/shared";
import { useRef, useState } from "react";
import { HeldNotice } from "#src/components/HeldNotice.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { usePhoneBeside } from "#src/components/phone/usePhoneBeside.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { KindPicker } from "#src/components/quests/KindPicker.tsx";
import { QuestFields } from "#src/components/quests/QuestFields.tsx";
import { QuestPhone } from "#src/components/quests/QuestPhone.tsx";
import type { Around } from "#src/components/quests/quest-part.tsx";
import {
  useQuestForm,
  type QuestForm,
  type QuestStart,
} from "#src/components/quests/use-quest-form.ts";
import { useQuestSaving } from "#src/components/quests/use-quest-saving.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { textFor, type QuestView } from "#src/lib/quests.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

type Open = Place &
  Readonly<{
    start: QuestStart;
    around: Around;
    /** People play already: what is saved is what they see. */
    live: boolean;
    menu?: MenuItems;
    close: () => void;
    done: (says: string) => void;
  }>;

/** The first step of a new quest: which kind it is. Nothing is sent from here; one press goes on. */
function KindDrawer({
  form,
  around: { featureOn, locationOn },
  close,
  ...place
}: Open & Readonly<{ form: QuestForm }>) {
  const { language } = place;
  const t = useTranslator(language);
  return (
    <FormDrawer
      language={language}
      title={t("quests.addQuest")}
      busy={false}
      unsaved={form.dirty}
      close={close}
      send={() => undefined}
    >
      <KindPicker
        language={language}
        current={form.kind}
        featureOn={featureOn}
        locationOn={locationOn}
        choose={form.choose}
      />
    </FormDrawer>
  );
}

/** What the drawer is called, and what its button does: while people play, saving is publishing. */
function useWords(language: Language, quest: QuestView | null, live: boolean) {
  const t = useTranslator(language);
  if (quest === null) {
    return { title: t("quests.addQuest"), action: t("quests.addQuest") };
  }
  return {
    title: textFor(quest.title, language),
    action: t(live ? "studio.save.forPlayers" : "studio.save.save"),
  };
}

/** The quest itself, with the player's own page of it beside it on the live phone, changing as it is typed. */
function QuestForms({
  form,
  start: { quest },
  around,
  live,
  menu = [],
  close,
  done,
  ...place
}: Open & Readonly<{ form: QuestForm }>) {
  const { language } = place;
  const { title, action } = useWords(language, quest, live);
  // The phone knows a new quest by an id of its own until the server gives it one.
  const [newId] = useState(() => crypto.randomUUID());
  const questId = quest?.id ?? newId;
  // Somebody who has just chosen a kind goes on with the quest's name.
  const name = useRef<HTMLElement>(null);
  const { busy, taken, send, dialog } = useQuestSaving({
    language,
    api: eventApi(place),
    quest,
    form,
    live,
    done,
  });
  const phone = usePhoneBeside(
    language,
    <QuestPhone {...place} questId={questId} draft={form.draft} />,
  );
  return (
    <FormDrawer
      language={language}
      title={title}
      menu={menu}
      before={
        quest === null ? undefined : (
          <HeldNotice language={language} kind="quest" targetId={quest.id} />
        )
      }
      action={action}
      busy={busy}
      unsaved={form.dirty && !taken}
      beside={phone.beside}
      second={phone.second}
      first={quest === null ? name : undefined}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <QuestFields
        place={place}
        form={form}
        busy={busy}
        around={around}
        isNew={quest === null}
        name={name}
      />
      {phone.sheet}
      {dialog}
    </FormDrawer>
  );
}

/**
 * One quest, new or saved (OD-30): a new one starts with its kind, then asks only for what that kind needs. What is typed
 * lives here, over both steps, so another kind keeps the name and everything else.
 */
export function QuestDrawer(open: Open) {
  const form = useQuestForm(open.language, open.start);
  return form.choosing ? (
    <KindDrawer {...open} form={form} />
  ) : (
    <QuestForms {...open} form={form} />
  );
}
