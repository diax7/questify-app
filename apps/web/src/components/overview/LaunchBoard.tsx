"use client";

import { readinessSchema, type Language, type Readiness } from "@questify/shared";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { ChecklistGroups, Progress } from "#src/components/overview/Checklist.tsx";
import type { HereSteps } from "#src/components/overview/EventHead.tsx";
import styles from "#src/components/overview/overview.module.css";
import { TryOnPhone } from "#src/components/overview/TryOnPhone.tsx";
import { useActivation, type Standing } from "#src/components/overview/use-activation.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { ACTIVATION_ID, TRY_ID, checklistOf } from "#src/lib/overview.ts";
import { Notice } from "#src/ui/Feedback.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";

const readinessOf = (body: unknown): Readiness | undefined => readinessSchema.safeParse(body).data;

/** What others do to the event shows within a minute. */
const EVERY_MS = 60_000;

/** The event's checklist, read again by itself: every minute, and right after anything in the event was changed here. */
export const useReadiness = (api: string) =>
  useEventRead(`${api}/readiness`, readinessOf, api, EVERY_MS);

/** Brings a part of this page into sight, and the focus to its title. */
function goTo(id: string): void {
  const title = document.getElementById(id);
  if (title !== null) {
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: "center" });
  }
}

/** What is missing before the event starts, where it stands with Questify, and the steps that are done right here. */
export function useLaunch(info: EventInfo) {
  const read = useReadiness(eventApi(info));
  const standing = useActivation(info);
  const readOnly = useReadOnly();
  const here: HereSteps = {
    [`#${ACTIVATION_ID}`]: standing.ask,
    [`#${TRY_ID}`]: () => goTo(TRY_ID),
  };
  return {
    read,
    standing,
    here,
    checklist:
      read.state.kind === "ready" ? checklistOf(read.state.value, info.owner, readOnly) : null,
  };
}

/** Why Questify did not open the event, once it said no. */
export function Refused({
  language,
  standing,
}: Readonly<{ language: Language; standing: Standing }>) {
  const t = useTranslator(language);
  return standing.note === null ? null : (
    <Notice tone="danger">{t("activation.rejected", { note: standing.note })}</Notice>
  );
}

/**
 * The time before the start (FR-1845): the checklist, line by line, and the code to try the event on a phone. The event's
 * own page and the last step of the guided setup show the same.
 */
export function LaunchBoard({
  info,
  launch: { read, standing, here, checklist },
}: Readonly<{ info: EventInfo; launch: ReturnType<typeof useLaunch> }>) {
  const { language } = info;
  return (
    <>
      <Refused language={language} standing={standing} />
      <div className={styles.split}>
        <div className={styles.groups}>
          <Awaited language={language} read={read}>
            {checklist === null ? null : (
              <>
                <Progress language={language} checklist={checklist} />
                <ChecklistGroups
                  info={info}
                  standing={standing}
                  here={here}
                  checklist={checklist}
                />
              </>
            )}
          </Awaited>
        </div>
        <TryOnPhone info={info} />
      </div>
      {standing.dialog}
    </>
  );
}
