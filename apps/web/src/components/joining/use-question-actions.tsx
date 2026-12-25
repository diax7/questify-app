"use client";

import { joinFieldLabel, type Language } from "@questify/shared";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { movedQuestion, withoutQuestion } from "#src/lib/join-questions.ts";
import type { JoinField, JoinSetup } from "#src/lib/joining.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

const FIELDS = "/join/fields";

/**
 * What can be done with a question without opening it: it moves up and down, and it goes with its answers, which it asks
 * first. A full name that shows needs its question, so taking that one away shows the username again before it.
 */
export function useQuestionActions(
  language: Language,
  api: string,
  setup: JoinSetup | undefined,
  done: (says: string) => void,
) {
  const t = useTranslator(language);
  const { busy, send, change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const move = (id: string, step: -1 | 1) => {
    if (setup !== undefined) {
      void change({ method: "PUT", path: FIELDS, payload: movedQuestion(setup, id, step) });
    }
  };
  const remove = ({ id, kind, label }: JoinField) => {
    if (setup === undefined) {
      return;
    }
    const { names } = setup;
    const showsIt = kind === "full_name" && names.display !== "username";
    ask({
      title: t("office.removeQuestion"),
      body: t(showsIt ? "office.answersAndNamesGo" : "office.answersGo"),
      facts: (
        <strong>
          <bdi>{joinFieldLabel({ kind, label }, language)}</bdi>
        </strong>
      ),
      confirmLabel: t("joinFields.remove"),
      tone: "danger",
      run: async () => {
        const payload = { display: "username", audience: names.audience };
        const free =
          !showsIt || (await send({ method: "PUT", path: "/join/names", payload })) !== null;
        const body = withoutQuestion(setup, id);
        if (free && (await send({ method: "PUT", path: FIELDS, payload: body })) !== null) {
          done(t("office.questionRemoved"));
        }
      },
    });
  };
  const menuOf = (field: JoinField): MenuItems => {
    const fields = setup?.fields ?? [];
    const at = fields.findIndex(({ id }) => id === field.id);
    return [
      at > 0 && {
        label: t("joinFields.up"),
        icon: "arrowUp",
        select: () => move(field.id, -1),
      },
      at < fields.length - 1 && {
        label: t("joinFields.down"),
        icon: "arrowDown",
        select: () => move(field.id, 1),
      },
      {
        label: t("joinFields.remove"),
        icon: "trash",
        danger: true,
        select: () => remove(field),
      },
    ];
  };
  return { busy, menuOf, dialog };
}

export type QuestionActions = ReturnType<typeof useQuestionActions>;
