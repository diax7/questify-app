"use client";

import { formatNumber, joinFieldLabel } from "@questify/shared";
import type { Place } from "#src/components/joining/use-joining.ts";
import type { QuestionActions } from "#src/components/joining/use-question-actions.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { MOST_QUESTIONS } from "#src/lib/join-questions.ts";
import type { JoinSetup } from "#src/lib/joining.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** What people are asked when they join, in the order they are asked it (FR-129). */
export function JoinQuestions({
  place: { language },
  setup: { fields },
  hrefOf,
  add,
  actions,
}: Readonly<{
  place: Place;
  setup: JoinSetup;
  /** The address of a question's form, and the press for a new one; left out once nothing can change. */
  hrefOf: ((id: string) => string) | undefined;
  add: (() => void) | undefined;
  actions: QuestionActions;
}>) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  return (
    <PagePart
      title={t("office.questions")}
      count={t("submission.counter", {
        count: number(fields.length),
        max: number(MOST_QUESTIONS),
      })}
      aside={
        <>
          {infoTip(t, "joinFields.intro")}
          {add === undefined || fields.length >= MOST_QUESTIONS ? null : (
            <Button size="sm" onClick={add}>
              <Icon name="plus" />
              {t("office.addQuestion")}
            </Button>
          )}
        </>
      }
    >
      <List ordered>
        {fields.length === 0 ? (
          <ListRow language={language} icon="help" title={t("office.noQuestions")} />
        ) : (
          fields.map((field) => (
            <ListRow
              key={field.id}
              language={language}
              icon={field.options === null ? "edit" : "list"}
              title={joinFieldLabel(field, language)}
              href={hrefOf?.(field.id)}
              state={field.required ? <Badge>{t("joinFields.required")}</Badge> : undefined}
              facts={[
                field.required ? null : t("office.optional"),
                field.options === null
                  ? null
                  : t("office.choices", { count: number(field.options.length) }),
              ]}
              menu={hrefOf === undefined ? [] : actions.menuOf(field)}
            />
          ))
        )}
      </List>
    </PagePart>
  );
}
