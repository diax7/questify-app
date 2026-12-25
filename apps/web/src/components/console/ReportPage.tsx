"use client";

import {
  HOLD_REASONS,
  formatNumber,
  isHoldKind,
  type Language,
  type LiveHold,
  type ReportDetail,
  type ReportEntry,
  type ReportKind,
  type ReportOutcome,
  type ReportSnapshot,
} from "@questify/shared";
import { useState, type ReactNode } from "react";
import { ActionDialog, ReasonDialog } from "#src/components/console/ActionDialog.tsx";
import { OnePage } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/console.module.css";
import { LongList } from "#src/components/console/LongList.tsx";
import { useWhy } from "#src/components/console/use-why.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { clockOf } from "#src/lib/console-organizers.ts";
import {
  HOLDS_API,
  OUTCOME_KEYS,
  RELEASE_HOLD_API,
  dueText,
  inLanguage,
  outcomesFor,
  readDetail,
  resolvePath,
  saysTheSame,
  snapshotLabel,
  targetPath,
} from "#src/lib/console-reports.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Badge, Muted, Notice } from "#src/ui/Feedback.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Facts, List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RemotePhoto } from "#src/ui/RemotePhoto.tsx";
import { Columns, Section, Stack } from "#src/ui/Section.tsx";
import { TextLink } from "#src/ui/Text.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type About = Speaks & Readonly<{ detail: ReportDetail; name: string }>;
/** Closes the dialog, says what was done and reads the report again. */
type Done = Readonly<{ close: () => void; done: (says: string) => void }>;

/** Takes it away from the players, with a reason and a note the organizer reads. Its reports close with it (FR-1404). */
function UnpublishDialog({ language, detail, name, close, done }: About & Done) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const why = useWhy({
    language,
    reasons: HOLD_REASONS.map((code) => ({ code, label: t(`reports.reason.${code}`) })),
    noteLabel: t("console.report.noteOrganizer"),
    busy,
  });
  const unpublish = async (form: HTMLFormElement) => {
    const reason = why.take();
    if (reason === null) {
      focusFirst(form);
      return;
    }
    const payload = { kind: detail.kind, targetId: detail.targetId, ...reason };
    if ((await send({ method: "POST", path: HOLDS_API, payload })) !== null) {
      done(t("console.report.outcome.unpublished"));
    }
  };
  return (
    <ActionDialog
      language={language}
      title={t("hq.unpublish.title", { name: isolate(name) })}
      body={t("hq.unpublish.body")}
      action={t("console.report.unpublish")}
      danger
      busy={busy}
      first={why.first}
      cancel={close}
      send={(form) => void unpublish(form)}
    >
      {why.fields}
    </ActionDialog>
  );
}

function RepublishDialog({ language, detail, name, close, done }: About & Done) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const republish = async (note: string) => {
    const payload = { kind: detail.kind, targetId: detail.targetId, note };
    if ((await send({ method: "POST", path: RELEASE_HOLD_API, payload })) !== null) {
      done(t("hq.republish.done"));
    }
  };
  return (
    <ReasonDialog
      language={language}
      title={t("hq.republish.title", { name: isolate(name) })}
      body={t("hq.republish.body")}
      label={t("console.report.noteRelease")}
      action={t("console.report.republish")}
      busy={busy}
      cancel={close}
      send={(note) => void republish(note)}
    />
  );
}

/** That players do not see it, since when and why, with the way back beside it. */
function Held({
  language,
  hold,
  republish,
}: Speaks & Readonly<{ hold: LiveHold; republish: () => void }>) {
  const t = translatorFor(language);
  return (
    <Notice tone="warning" as="div">
      <div className={styles.standing}>
        <p>
          {t("console.report.heldSince", {
            time: clockOf(hold.heldAt, language),
            reason: t(`reports.reason.${hold.reasonCode}`),
          })}{" "}
          <span dir="auto">{hold.note}</span>
        </p>
        <Button onClick={republish}>{t("console.report.republish")}</Button>
      </div>
    </Notice>
  );
}

/** What it says, as text: its title and its words in the reader's language, or that it is gone. */
function Said({
  language,
  title,
  snapshot,
  children,
}: Speaks & Readonly<{ title: string; snapshot: ReportSnapshot | null; children?: ReactNode }>) {
  const text = inLanguage(snapshot?.text, language);
  return (
    <Section title={title} look="sub">
      {snapshot === null ? (
        <Muted>{translatorFor(language)("console.report.gone")}</Muted>
      ) : (
        <strong>
          <bdi>{snapshotLabel(snapshot, language)}</bdi>
        </strong>
      )}
      {text === "" ? null : <p dir="auto">{text}</p>}
      {children}
    </Section>
  );
}

/** The reported photo of an event's wall, as long as it is there. */
function Photo({ language, photo }: Speaks & Pick<ReportDetail, "photo">) {
  const t = translatorFor(language);
  return photo === undefined || photo === null ? null : (
    <RemotePhoto src={photo.url} alt={t("photo.alt")} expired={t("photo.expired")} />
  );
}

/** What was reported, and under it what it says now when that is not the same any more. */
function Content({
  language,
  detail: { current, photo, reports },
}: Speaks & Readonly<{ detail: ReportDetail }>) {
  const t = translatorFor(language);
  const reported = reports[0]?.snapshot ?? null;
  const picture = <Photo language={language} photo={photo} />;
  if (reports.length === 0 || saysTheSame(reported, current)) {
    return (
      <Said language={language} title={t("console.report.reported")} snapshot={current}>
        {picture}
      </Said>
    );
  }
  return (
    <>
      <Said language={language} title={t("console.report.reported")} snapshot={reported} />
      <Said language={language} title={t("console.report.now")} snapshot={current}>
        {picture}
      </Said>
    </>
  );
}

/** Where the rest is done: the player's record (rename, ban) or the event itself (suspend). */
function Elsewhere({ language, detail }: Speaks & Readonly<{ detail: ReportDetail }>) {
  const t = translatorFor(language);
  const { kind, player, event } = detail;
  if (kind === "username" && player !== null && player.status !== "deleted") {
    return (
      <ButtonLink href={`/${language}/console/players/${player.id}`}>
        {t("hq.openPlayer")}
      </ButtonLink>
    );
  }
  return kind === "event" && event !== null ? (
    <ButtonLink href={`/${language}/console/events/${event.id}`}>{t("hq.openEvent")}</ButtonLink>
  ) : null;
}

/** What can be done about it, right under what was reported: close its reports, or take it away, which stands last. */
function Decision({
  language,
  detail,
  unpublish,
  close,
}: Speaks &
  Readonly<{
    detail: ReportDetail;
    unpublish: () => void;
    close: (outcome: ReportOutcome) => void;
  }>) {
  const t = translatorFor(language);
  const { kind, current, hold, reports } = detail;
  const open = reports.some((report) => report.status === "open");
  return (
    <div className={styles.decision}>
      {open
        ? outcomesFor(detail).map((outcome) =>
            outcome === "dismissed" ? (
              <Button key={outcome} onClick={() => close(outcome)}>
                {t(OUTCOME_KEYS.dismissed)}
              </Button>
            ) : (
              <Button key={outcome} variant="primary" onClick={() => close(outcome)}>
                {t("liveOps.rowAction", {
                  action: t("console.report.close"),
                  name: t(OUTCOME_KEYS[outcome]),
                })}
              </Button>
            ),
          )
        : null}
      <Elsewhere language={language} detail={detail} />
      {isHoldKind(kind) && current !== null && hold === null ? (
        <Button variant="danger" onClick={unpublish}>
          {t(`hq.unpublish.${kind}`)}
        </Button>
      ) : null}
    </div>
  );
}

function ReportRow({ language, report }: Speaks & Readonly<{ report: ReportEntry }>) {
  const t = translatorFor(language);
  const { outcome } = report;
  return (
    <ListRow
      language={language}
      title={t(`reports.reason.${report.reason}`)}
      state={
        <>
          {report.marked ? <Badge tone="danger">{t("console.report.marked")}</Badge> : null}
          {report.status === "open" ? null : (
            <Badge>
              {outcome === null || outcome === "dismissed"
                ? t("hq.report.dismissed")
                : t(OUTCOME_KEYS[outcome])}
            </Badge>
          )}
        </>
      }
      facts={[
        report.reporter === null ? t("console.report.reporterGone") : `@${report.reporter}`,
        clockOf(report.createdAt, language),
      ]}
      quote={report.note ?? undefined}
    />
  );
}

type Left = ReturnType<typeof dueText> | null;

/** The time left to answer the report that waits longest; null when none is open. */
function leftOf(open: readonly ReportEntry[], now: number | null, language: Language): Left {
  const [due] = open
    .map((report) => report.dueAt)
    .toSorted((one, other) => Date.parse(one) - Date.parse(other));
  return due === undefined || now === null ? null : dueText(due, now, language);
}

/** What makes it pressing, and that its event is stopped already. */
function Tags({
  language,
  detail: { event },
  urgent,
  left,
}: Speaks & Readonly<{ detail: ReportDetail; urgent: boolean; left: Left }>) {
  const t = translatorFor(language);
  return (
    <>
      {urgent ? <Badge tone="danger">{t("console.reports.urgent")}</Badge> : null}
      {left?.late === true ? <Badge tone="warning">{left.text}</Badge> : null}
      {event?.suspended === true ? (
        <Badge tone="danger">{t("console.flags.suspended")}</Badge>
      ) : null}
    </>
  );
}

/** What it is and where it stands, over everything else. */
function Header({
  language,
  detail,
  name,
  back,
}: About & Readonly<{ back: Readonly<{ href: string; label: string }> }>) {
  const { kind, event } = detail;
  const open = detail.reports.filter((report) => report.status === "open");
  const left = leftOf(open, useNow(), language);
  return (
    <PageHeader
      title={<bdi>{name}</bdi>}
      back={back}
      state={
        <Tags
          language={language}
          detail={detail}
          urgent={open.some((report) => report.urgent)}
          left={left}
        />
      }
      meta={
        <Facts
          facts={[
            left?.late === false ? left.text : null,
            translatorFor(language)(`reports.kind.${kind}`),
            event === null ? null : (
              <TextLink href={`/${language}/console/events/${event.id}`}>
                {inLanguage(event.name, language)}
              </TextLink>
            ),
            event?.organizer,
          ]}
        />
      }
    />
  );
}

/** How many complaints stand beside what was reported before "More": the decision under them stays on the first screen. */
const FIRST_REPORTS = 3;

/** Who reported it and why, never shown to anybody outside the Questify team. */
function Reports({ language, reports }: Speaks & Readonly<{ reports: readonly ReportEntry[] }>) {
  const title = translatorFor(language)("console.report.list");
  return reports.length === 0 ? null : (
    <Section
      look="sub"
      title={
        <>
          {title} <span className={styles.count}>{formatNumber(reports.length, language)}</span>
        </>
      }
    >
      <LongList
        language={language}
        rows={reports}
        first={FIRST_REPORTS}
        row={(report) => <ReportRow key={report.id} language={language} report={report} />}
        frame={(rows) => (
          <List flat label={title}>
            {rows}
          </List>
        )}
      />
    </Section>
  );
}

function Report({
  language,
  detail,
  back,
  reload,
}: Speaks &
  Readonly<{
    detail: ReportDetail;
    back: Readonly<{ href: string; label: string }>;
    reload: () => Promise<void>;
  }>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { send } = useChange(language, "");
  const { ask, dialog } = useConfirmation(language);
  const [act, setAct] = useState<"unpublish" | "republish" | null>(null);
  const { current, hold, reports } = detail;
  const name =
    snapshotLabel(current ?? reports[0]?.snapshot ?? null, language) || t("reports.untitled");
  const about = { language, detail, name };
  const steps: Done = {
    close: () => setAct(null),
    done: (says) => {
      setAct(null);
      say(says);
      void reload();
    },
  };
  const closeWith = (outcome: ReportOutcome) =>
    ask({
      title: t("hq.report.close.title", { name: isolate(name) }),
      body: t("hq.report.close.body"),
      confirmLabel: t(outcome === "dismissed" ? OUTCOME_KEYS.dismissed : "console.report.close"),
      run: async () => {
        const path = resolvePath(detail.kind, detail.targetId);
        if ((await send({ method: "POST", path, payload: { outcome } })) !== null) {
          say(t("hq.report.closed"));
          await reload();
        }
      },
    });
  return (
    <>
      <Header {...about} back={back} />
      {hold === null ? null : (
        <Held language={language} hold={hold} republish={() => setAct("republish")} />
      )}
      <Columns>
        <Stack>
          <Content language={language} detail={detail} />
        </Stack>
        <Reports language={language} reports={reports} />
      </Columns>
      <Decision
        language={language}
        detail={detail}
        unpublish={() => setAct("unpublish")}
        close={closeWith}
      />
      {act === "unpublish" ? <UnpublishDialog {...about} {...steps} /> : null}
      {act === "republish" ? <RepublishDialog {...about} {...steps} /> : null}
      {dialog}
    </>
  );
}

/**
 * One reported thing in the console (T-705b, FR-1404, FR-1414): what was reported beside who reported it and why, and
 * under them what can be done about it. Every look and action is kept in the Admin log, with ids only.
 */
export function ReportPage({
  language,
  kind,
  targetId,
}: Speaks & Readonly<{ kind: ReportKind; targetId: string }>) {
  const read = useConsoleRead(targetPath(kind, targetId), readDetail);
  const title = translatorFor(language)("console.reports.title");
  const back = { href: `/${language}/console/reports`, label: title };
  return (
    <OnePage language={language} read={read} title={title} back={back}>
      {(detail) => <Report language={language} detail={detail} back={back} reload={read.reload} />}
    </OnePage>
  );
}
