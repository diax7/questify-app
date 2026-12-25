"use client";

import { formatNumber, joinList, type Language, type MessageKey } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { WhatFields, WhoFields, type GiveForm } from "#src/components/players/GiveFields.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { POINTS_MAX, capProblem, pointsOf } from "#src/lib/awards.ts";
import {
  blankGift,
  checkBody,
  giftOf,
  giveProblems,
  givesPoints,
  readReached,
  type GiveDraft,
  type GiveField,
  type Person,
  type Reached,
} from "#src/lib/give.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { isolate } from "#src/lib/language.ts";
import { handleIn } from "#src/lib/players.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { textFor, type QuestView } from "#src/lib/quests.ts";
import { readQuestList } from "#src/lib/room.ts";
import { Muted, Notice } from "#src/ui/Feedback.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

const WRONG = {
  person: "liveOps.choosePerson",
  lines: "liveOps.linesMissing",
  finished: "liveOps.chooseOne",
  session: "liveOps.chooseOne",
  quest: "liveOps.chooseOne",
  points: "liveOps.numberWrong",
  reason: "liveOps.reasonMissing",
} as const satisfies Record<GiveField, MessageKey>;

/** What the server said about a field, for the form it was said about. */
type Said = Readonly<{ field: GiveField; text: string; of: GiveDraft }>;

/** The form as it is typed, and when it says what is wrong. */
function useGift(language: Language, person: Person | null) {
  const t = useTranslator(language);
  const [draft, change] = useState(() => blankGift(person));
  const [said, setSaid] = useState<Said | null>(null);
  const checked = useChecked<GiveField>();
  const wrong = giveProblems(draft);
  const empty = (field: GiveField) => field !== "person" && draft[field].trim() === "";
  return {
    draft,
    change,
    checked,
    wrong,
    dirty: JSON.stringify(draft) !== JSON.stringify(blankGift(person)),
    problem: (field: GiveField): string | undefined => {
      if (said?.field === field && said.of === draft) {
        return said.text;
      }
      return wrong.includes(field) && checked.says(field, empty(field))
        ? t(WRONG[field], { max: formatNumber(POINTS_MAX, language) })
        : undefined;
    },
    /** Something the server knows and the form does not: over the limit, nobody found. */
    tell: (field: GiveField, text: string) => setSaid({ field, text, of: draft }),
  };
}

/** What the check found beside the people who get it: names it does not know, and gifts made before. */
function CheckFacts({ language, reached }: Readonly<{ language: Language; reached: Reached }>) {
  const t = useTranslator(language);
  const { notFound, inactive, earlier } = reached;
  return (
    <>
      {earlier === 0 ? null : (
        <Notice tone="warning">
          {t("awards.bulkEarlier", { count: formatNumber(earlier, language) })}
        </Notice>
      )}
      {notFound.length === 0 ? null : (
        <Muted dir="auto">
          {t("awards.notFound", { lines: joinList(notFound.map(isolate), language) })}
        </Muted>
      )}
      {inactive.length === 0 ? null : (
        <Muted dir="auto">
          {t("awards.inactive", { lines: joinList(inactive.map(isolate), language) })}
        </Muted>
      )}
    </>
  );
}

const TARGET: Readonly<Record<GiveDraft["to"], GiveField>> = {
  person: "person",
  list: "lines",
  quest: "finished",
  session: "session",
};

/** The words of the one question before points are given, and of what is said once they are. */
function useGiftWords(language: Language, quests: readonly QuestView[]) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  const amountOf = (draft: GiveDraft): string => {
    const quest = quests.find(({ id }) => id === draft.quest);
    return givesPoints(draft) || quest === undefined
      ? number(pointsOf(draft.points) ?? 0)
      : `${textFor(quest.title, language)}: ${number(quest.points)}`;
  };
  return {
    /** Somebody by name; several people, or one the check does not name, by how many they are. */
    body: (draft: GiveDraft, reached: Reached | null): string => {
      const says = { points: amountOf(draft), reason: draft.reason.trim() };
      if (reached !== null && reached.count > 1) {
        return t("awards.bulkConfirmBody", { ...says, count: number(reached.count) });
      }
      const who = reached === null ? draft.person : reached.matched[0];
      return who === undefined
        ? t("liveOps.oneGets", says)
        : t("awards.confirmBody", { ...says, name: handleIn(who?.username ?? null, language) });
    },
    after: (draft: GiveDraft, answer: unknown): string => {
      if (draft.to === "person") {
        return t("awards.awarded", {
          points: amountOf(draft),
          name: handleIn(draft.person?.username ?? null, language),
        });
      }
      const count = (key: string) =>
        number(isRecord(answer) && typeof answer[key] === "number" ? answer[key] : 0);
      return t("awards.bulkDone", { awarded: count("awarded"), skipped: count("skipped") });
    },
  };
}

/**
 * The way from the button to the points: what the form says is wrong, for more than one person the server's word on who
 * that is, one question, and the gift itself.
 */
function useGiving(
  language: Language,
  api: string,
  { draft, checked, wrong, tell }: ReturnType<typeof useGift>,
  quests: readonly QuestView[],
  done: (says: string) => void,
) {
  const t = useTranslator(language);
  const words = useGiftWords(language, quests);
  const [checking, setChecking] = useState(false);
  const refuse = useRefusal(language);
  const { ask, dialog } = useConfirmation(language);
  const { busy, taken, decide } = useDecision(language, api, done, "", (body) => {
    const cap = capProblem(body, t);
    if (cap === undefined || !givesPoints(draft)) {
      return cap;
    }
    tell("points", cap);
    return null;
  });
  const give = async (reached: Reached | null, sheet: HTMLFormElement) => {
    const { path, payload } = giftOf(draft, reached);
    if (!(await decide({ method: "POST", path, payload }, (body) => words.after(draft, body)))) {
      focusFirst(sheet);
    }
  };
  const question = (reached: Reached | null, sheet: HTMLFormElement, facts?: ReactNode) =>
    ask({
      title: t("awards.confirmTitle"),
      body: words.body(draft, reached),
      facts,
      confirmLabel: t("studio.menu.give"),
      run: () => give(reached, sheet),
    });
  /** Who the points would reach; what the form says is wrong when that is nobody. */
  const look = async (sheet: HTMLFormElement) => {
    setChecking(true);
    const result = await requestJson("POST", `${api}/bulk-awards/preview`, checkBody(draft));
    setChecking(false);
    const reached = result.ok ? readReached(result.body) : undefined;
    if (reached === undefined) {
      refuse(result);
    } else if (reached.count === 0) {
      tell(TARGET[draft.to], t("awards.nobody"));
      focusFirst(sheet);
    } else {
      question(reached, sheet, <CheckFacts language={language} reached={reached} />);
    }
  };
  const send = (sheet: HTMLFormElement) => {
    checked.send();
    if (wrong.length > 0) {
      focusFirst(sheet);
    } else if (draft.to === "person") {
      question(null, sheet);
    } else {
      void look(sheet);
    }
  };
  return { busy: busy || checking, taken, send, dialog };
}

const NO_QUESTS: readonly QuestView[] = [];

/**
 * Points by hand (FR-308, FR-1712): who gets them, how many and why, and one question before they are given. For more
 * than one person the same button first asks the server who that is, so the question says how many. `person` opens the
 * form about one of them.
 */
export function GiveDrawer({
  language,
  api,
  person = null,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  person?: Person | null;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const owner = useEventInfo()?.owner === true;
  const reads = useEventRead(`${api}/quests`, readQuestList, api);
  const quests =
    reads.state.kind === "ready"
      ? reads.state.value.categories.flatMap((category) => category.quests)
      : NO_QUESTS;
  const gift = useGift(language, person);
  const { busy, taken, send, dialog } = useGiving(language, api, gift, quests, done);
  const form: GiveForm = {
    language,
    api,
    draft: gift.draft,
    change: gift.change,
    problem: gift.problem,
    leave: gift.checked.leave,
    disabled: busy,
    quests,
  };
  return (
    <FormDrawer
      language={language}
      title={
        person === null
          ? t("studio.menu.give")
          : t("liveOps.giveTo", { name: handleIn(person.username, language) })
      }
      needs={reads}
      action={t("studio.menu.give")}
      busy={busy}
      unsaved={gift.dirty && !taken}
      close={close}
      send={send}
    >
      <WhoFields form={form} fixed={person !== null} />
      <WhatFields form={form} owner={owner} />
      {dialog}
    </FormDrawer>
  );
}
