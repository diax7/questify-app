"use client";

import type { Language } from "@questify/shared";
import { Answer } from "#src/components/console/Answer.tsx";
import { Challenges } from "#src/components/console/DailyChallenges.tsx";
import { Questions } from "#src/components/console/DailyQuestions.tsx";
import { DailyWords } from "#src/components/console/DailyWords.tsx";
import { GuessList } from "#src/components/console/GuessList.tsx";
import { useTab } from "#src/components/console/use-tab.ts";
import { warningsOf } from "#src/lib/console-daily.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useDaily, type Daily } from "#src/lib/use-daily-console.ts";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { LookAgain } from "#src/ui/Icon.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

const TABS = [
  { key: "daily", kind: "challenge" },
  { key: "words", kind: "word" },
] as const;

/** The plan and the bank it is made of. When neither came there is one thing to press, and it asks for both. */
function DailyPart({ language, daily }: Readonly<{ language: Language; daily: Daily }>) {
  const { schedule, bank } = daily;
  if (schedule.state.kind === "failed" && bank.state.kind === "failed") {
    const reload = async () => {
      await Promise.all([schedule.reload(), bank.reload()]);
    };
    return (
      <Answer language={language} read={{ state: schedule.state, reload }}>
        {() => null}
      </Answer>
    );
  }
  return (
    <>
      <Challenges language={language} daily={daily} />
      <Questions language={language} daily={daily} />
    </>
  );
}

/**
 * What players find every day (T-406c, FR-732, FR-1733, FR-1811, FR-1814): the daily challenge with its question bank,
 * and the daily words with the list of allowed guesses. A tab carries a sign while its plan is running out.
 */
export function ContentPage({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const [tab, show] = useTab(["daily", "words"]);
  const daily = useDaily();
  const { state } = daily.schedule;
  const low = state.kind === "ready" ? warningsOf(state.value.status) : [];
  return (
    <Stack>
      <PageHeader title={t("console.content.title")} />
      <Tabs
        label={t("console.content.sections")}
        items={TABS.map(({ key, kind }) => ({
          key,
          label: low.some((warning) => warning.kind === kind) ? (
            <>
              {t(`console.content.tab.${key}`)} <LookAgain />
              <ScreenReaderOnly>{t("console.content.needsAttention")}</ScreenReaderOnly>
            </>
          ) : (
            t(`console.content.tab.${key}`)
          ),
          current: tab === key,
          select: () => show(key),
        }))}
      />
      {tab === "daily" ? (
        <DailyPart language={language} daily={daily} />
      ) : (
        <>
          <DailyWords language={language} daily={daily} />
          <GuessList language={language} />
        </>
      )}
    </Stack>
  );
}
