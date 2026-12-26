"use client";

import {
  SETUP_STEP_COUNT,
  stepAt,
  type Language,
  type SetupProgress,
  type SetupStep,
} from "@questify/shared";
import { useEffect, useRef, type ReactNode } from "react";
import { DraftGuard } from "#src/components/DraftGuard.tsx";
import { eventPages, useEventInfo, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import type { Own } from "#src/components/overview/EventHead.tsx";
import { NotRead } from "#src/components/overview/NotRead.tsx";
import styles from "#src/components/setup/setup.module.css";
import { StepBody } from "#src/components/setup/SetupSteps.tsx";
import { StepsDrawer } from "#src/components/setup/StepList.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Translate } from "#src/lib/language.ts";
import { alonePath, stepNameKey } from "#src/lib/setup.ts";
import { useSetupWizard, type SetupWizardState } from "#src/lib/use-setup-wizard.ts";
import { useStepMoves, type StepMoves } from "#src/lib/use-step-moves.ts";
import { UnsavedHost, useUnsavedReports } from "#src/lib/use-unsaved.ts";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Meter } from "#src/ui/Feedback.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack, Toolbar } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** The interview as it was read, with the event it is about. */
type Opened = Own & Readonly<{ wizard: SetupWizardState; progress: SetupProgress }>;

/** While it is read where the interview stands, and when that did not come. */
function NotOpen({ language, wizard }: Readonly<{ language: Language; wizard: SetupWizardState }>) {
  const { t, failed, retry } = wizard;
  return (
    <Stack>
      <PageHeader title={t("setup.title")} />
      {failed ? (
        <Failed language={language} retry={retry} />
      ) : (
        <Skeleton label={t("common.loading")} shape="form" />
      )}
    </Stack>
  );
}

/** Every step begins at its name: seen from the top of the page, and read out. */
function useStepTitle(step: SetupStep) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    title.current?.focus({ preventScroll: true });
  }, [step]);
  return title;
}

/** One step: its name as the page's title, what it asks for, and the ways on under it. */
function StepPage({
  info,
  facts,
  t,
  step,
  moves,
  draft: { unsaved, report },
  place = [],
  menu,
  bar,
  ways,
  children,
}: Own &
  Readonly<{
    t: Translate;
    step: SetupStep;
    moves: StepMoves;
    draft: ReturnType<typeof useUnsavedReports>;
    /** Which of the ten steps this is, and the way to the others. */
    place?: readonly ReactNode[];
    menu?: ReactNode;
    bar?: ReactNode;
    /** The ways on: at a phone's bottom edge, unless something is unsaved. That place is Save's then. */
    ways: ReactNode;
    children?: ReactNode;
  }>) {
  const { language } = info;
  const title = useStepTitle(step);
  return (
    <Stack>
      <PageHeader
        titleRef={title}
        title={t(stepNameKey(step))}
        tab={t("setup.title")}
        meta={<Facts facts={[t("setup.title"), ...place]} />}
        menu={menu}
      />
      {bar}
      <UnsavedHost.Provider value={report}>
        <StepBody key={step} step={step} info={info} facts={facts} t={t} flow={moves.flow} />
      </UnsavedHost.Provider>
      <div className={styles.moves} data-primary-action={unsaved ? undefined : ""}>
        {ways}
      </div>
      {children}
      <DraftGuard language={language} dirty={unsaved} />
      {moves.dialog}
    </Stack>
  );
}

/** One step alone, opened from the page it explains (FR-1756). Done leads back there; Save comes first while it is there. */
function OneStep({
  wizard,
  progress,
  step,
  from,
  ...own
}: Opened & Readonly<{ step: SetupStep; from: string | undefined }>) {
  const { t } = wizard;
  const pages = eventPages(own.info);
  const draft = useUnsavedReports();
  const moves = useStepMoves({
    wizard,
    progress,
    language: own.info.language,
    leaveTo: pages,
    unsaved: draft.unsaved,
    alone: (target) => alonePath(own.info, target, from),
  });
  return (
    <StepPage
      {...own}
      t={t}
      step={step}
      moves={moves}
      draft={draft}
      ways={
        <Toolbar align="end">
          <ButtonLink
            variant={draft.unsaved ? "secondary" : "primary"}
            href={from === undefined ? pages : `${pages}/${from}`}
          >
            {t("setup.done")}
          </ButtonLink>
        </Toolbar>
      }
    />
  );
}

/**
 * Back, Skip this step and Continue. While something on the step is not saved, Save is the page's one main button, and
 * these ask before they drop it.
 */
function Moves({
  t,
  number,
  busy,
  unsaved,
  moves,
}: Readonly<{ t: Translate; number: number; busy: boolean; unsaved: boolean; moves: StepMoves }>) {
  const last = number === SETUP_STEP_COUNT;
  return (
    <Toolbar align="between">
      <span>
        {number === 1 ? null : (
          <Button disabled={busy} onClick={moves.back}>
            {t("common.back")}
          </Button>
        )}
      </span>
      <Toolbar>
        {last ? null : (
          <Button disabled={busy} onClick={moves.skip}>
            {t("setup.skipStep")}
          </Button>
        )}
        <Button
          variant={unsaved ? "secondary" : "primary"}
          disabled={busy}
          aria-busy={busy}
          onClick={moves.next}
        >
          {t(last ? "setup.finish" : "common.continue")}
        </Button>
      </Toolbar>
    </Toolbar>
  );
}

/** The step the interview has come to, with the ten of them one press away. */
function Interview({ wizard, progress, ...own }: Opened) {
  const { t, busy } = wizard;
  const { language } = own.info;
  const number = progress.currentStep;
  const draft = useUnsavedReports();
  const moves = useStepMoves({
    wizard,
    progress,
    language,
    leaveTo: eventPages(own.info),
    unsaved: draft.unsaved,
    alone: undefined,
  });
  const menu = [{ label: t("setup.skipAll"), icon: "skip", select: moves.skipEverything }] as const;
  return (
    <StepPage
      {...own}
      t={t}
      step={stepAt(number) ?? "basics"}
      moves={moves}
      draft={draft}
      place={[
        t("studio.countOf", { count: number, limit: SETUP_STEP_COUNT }),
        <button
          key="all"
          type="button"
          className={styles.all}
          onClick={() => moves.setListing(true)}
        >
          {t("setup.allSteps")}
        </button>,
      ]}
      menu={<RowMenu language={language} title={t("setup.title")} items={menu} />}
      bar={
        <Meter
          share={number / SETUP_STEP_COUNT}
          reading={{
            label: t("setup.progressLabel"),
            now: number,
            max: SETUP_STEP_COUNT,
            text: t("setup.stepOf", { step: number, total: SETUP_STEP_COUNT }),
          }}
        />
      }
      ways={<Moves t={t} number={number} busy={busy} unsaved={draft.unsaved} moves={moves} />}
    >
      {moves.listing ? (
        <StepsDrawer
          language={language}
          t={t}
          flow={moves.flow}
          close={() => moves.setListing(false)}
        />
      ) : null}
    </StepPage>
  );
}

type Asked = Readonly<{
  /** The step the address names; the interview opens there instead of where it was left. */
  startAt?: SetupStep | undefined;
  /** Shows the one step alone, for a page's "Explain this" (FR-1756): nothing about the interview is saved. */
  only: boolean;
  /** The page "Done" returns to from a step that stands alone (its address after the event's own). */
  from?: string | undefined;
}>;

function Setup({ asked: { startAt, only, from }, ...own }: Own & Readonly<{ asked: Asked }>) {
  const wizard = useSetupWizard(own.info, startAt);
  const { progress } = wizard;
  if (progress === null) {
    return <NotOpen language={own.info.language} wizard={wizard} />;
  }
  const opened = { ...own, wizard, progress };
  return only ? (
    <OneStep {...opened} step={startAt ?? "basics"} from={from} />
  ) : (
    <Interview {...opened} />
  );
}

/** Nothing can be changed now, and every step is there to change something: the way back to the event, which says why. */
function Shut({ info }: Readonly<{ info: EventInfo }>) {
  const t = useTranslator(info.language);
  return (
    <Stack>
      <PageHeader title={t("setup.title")} />
      <StateView
        art="guide-wait"
        title={t("studio.state.readOnly")}
        action={<ButtonLink href={eventPages(info)}>{t("studio.menu.overview")}</ButtonLink>}
      />
    </Stack>
  );
}

/**
 * The guided setup (T-605, FR-1751 to FR-1757, FR-1846): ten steps, one matter each, every one skippable and the whole
 * interview too, saved at each move so it resumes at the same step (FR-1754). A step only shows the forms, switches and
 * pages the event's menu has, so a choice is saved by the same operation as there and stays changeable there.
 */
export function SetupWizard(asked: Asked) {
  const info = useEventInfo();
  const readOnly = useReadOnly();
  if (info === null) {
    return null;
  }
  if (readOnly) {
    return <Shut info={info} />;
  }
  return info.facts === null ? (
    <NotRead info={info} />
  ) : (
    <Setup key={info.eventId} info={info} facts={info.facts} asked={asked} />
  );
}
