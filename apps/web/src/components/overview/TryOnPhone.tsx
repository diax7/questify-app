"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useCopy } from "#src/components/organizer/use-copy.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { NotLoaded } from "#src/components/overview/NotLoaded.tsx";
import styles from "#src/components/overview/overview.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { rehearsalLink } from "#src/lib/app-link.ts";
import { TRY_ID } from "#src/lib/overview.ts";
import {
  holdsData,
  readRehearsal,
  rehearsalActionPath,
  type RehearsalAction,
  type RehearsalView,
} from "#src/lib/rehearsal.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { QrImage } from "#src/ui/QrImage.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Section } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { CodeText } from "#src/ui/Text.tsx";

/** The rehearsal, and its code while that still opens the event. */
type Try = Readonly<{ view: RehearsalView; code: string | null }>;

function tryOf(body: unknown): Try | undefined {
  const view = readRehearsal(isRecord(body) ? body["rehearsal"] : undefined);
  return view === undefined ? undefined : { view, code: view.open ? view.code : null };
}

/** What the team's phones have left behind, which goes when the event starts. */
function Held({ language, view }: Readonly<{ language: Language; view: RehearsalView }>) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  const { accounts, completions, points, reservations } = view.now;
  return (
    <Facts
      facts={[
        t("rehearsal.accounts", { count: number(accounts), cap: number(view.cap) }),
        holdsData(view.now) &&
          t("rehearsal.counts", {
            completions: number(completions),
            points: number(points),
            reservations: number(reservations),
          }),
      ]}
    />
  );
}

/** The code to scan with the phone of whoever stands beside, and under it the same one to type or to send. */
function TheCode({ language, code }: Readonly<{ language: Language; code: string }>) {
  const t = useTranslator(language);
  const copy = useCopy(language);
  return (
    <>
      <QrImage text={rehearsalLink(code)} label={t("events.join.qr")} />
      <CodeText dir="ltr">{code}</CodeText>
      <Button size="sm" onClick={() => void copy(code)}>
        <Icon name="copy" />
        {t("rehearsal.copy")}
      </Button>
    </>
  );
}

/** A new code, and a clean start: both ask first. */
function TryMenu({ info, view }: Readonly<{ info: EventInfo; view: RehearsalView }>) {
  const { language } = info;
  const t = useTranslator(language);
  const { change } = useChange(language, eventApi(info));
  const { ask, dialog } = useConfirmation(language);
  const send = (what: RehearsalAction, says: string) =>
    change({ method: "POST", path: rehearsalActionPath("/rehearsal", what) }, says);
  const rotate = () =>
    ask({
      title: t("studio.try.changeTitle"),
      body: t("rehearsal.rotateConfirm"),
      confirmLabel: t("rehearsal.rotate"),
      tone: "danger",
      run: () => send("rotate", t("studio.try.changed")),
    });
  const erase = () =>
    ask({
      title: t("studio.try.eraseTitle"),
      body: t("rehearsal.eraseConfirm"),
      confirmLabel: t("rehearsal.erase"),
      tone: "danger",
      run: () => send("erase", t("studio.toast.deleted")),
    });
  return (
    <>
      <RowMenu
        language={language}
        title={t("studio.tryPhone")}
        items={[
          { label: t("rehearsal.rotate"), icon: "undo", select: rotate },
          holdsData(view.now) && {
            label: t("rehearsal.erase"),
            icon: "trash",
            danger: true,
            select: erase,
          },
        ]}
      />
      {dialog}
    </>
  );
}

/** The card and its name, with whatever has come of it so far. */
function TryCard({
  language,
  actions,
  children,
}: Readonly<{ language: Language; actions?: ReactNode; children: ReactNode }>) {
  const t = useTranslator(language);
  return (
    <Section
      titleId={TRY_ID}
      title={t("studio.tryPhone")}
      info={infoTip(t, "studio.try.info")}
      actions={actions}
    >
      {children}
    </Section>
  );
}

/**
 * The rehearsal (FR-1721, FR-1722): the code the team joins with on its own phones, and what it has done so far. All of
 * it goes when the event starts; the info button says so. Nothing is here once the code no longer opens the event, nor for
 * a Questify admin who only looks: the server shows one no rehearsal (ADR-524).
 */
export function TryOnPhone({ info }: Readonly<{ info: EventInfo }>) {
  const { language } = info;
  const t = useTranslator(language);
  const readOnly = useReadOnly();
  const path = `${eventApi(info)}/rehearsal`;
  const { state, reload } = useEventRead(path, tryOf, path);
  if (state.kind === "failed" && state.gone === true) {
    return null;
  }
  if (state.kind !== "ready") {
    return (
      <TryCard language={language}>
        {state.kind === "loading" ? (
          <Skeleton label={t("common.loading")} shape="form" />
        ) : (
          <NotLoaded language={language} retry={() => void reload()} />
        )}
      </TryCard>
    );
  }
  const { code, view } = state.value;
  return code === null ? null : (
    <TryCard
      language={language}
      actions={readOnly ? undefined : <TryMenu info={info} view={view} />}
    >
      <div className={styles.code}>
        <TheCode language={language} code={code} />
        <Held language={language} view={view} />
      </div>
    </TryCard>
  );
}
