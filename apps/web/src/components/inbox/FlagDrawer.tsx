"use client";

import { formatEventTime, type Language } from "@questify/shared";
import { useCallback, useState, type ReactNode } from "react";
import { Ago } from "#src/components/inbox/Ago.tsx";
import {
  caseQuestion,
  type CaseAction,
  type CaseQuestion,
} from "#src/components/inbox/case-questions.ts";
import { ConfirmDialog } from "#src/components/ConfirmDialog.tsx";
import { FlagEvidence } from "#src/components/inbox/FlagEvidence.tsx";
import { personItem } from "#src/components/inbox/person.ts";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { PointsRecord } from "#src/components/players/PointsRecord.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  caseReasons,
  flagDetailOf,
  resolutionKey,
  type FlagDetail,
  type FlagLine,
} from "#src/lib/flags.ts";
import type { Translate } from "#src/lib/language.ts";
import { handleIn, handleOf } from "#src/lib/players.ts";
import { staffShown } from "#src/lib/support-label.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

type About = Readonly<{ language: Language; flag: FlagDetail }>;

/** How a closed case ended, who closed it and when, and what they wrote about it. */
function Ending({ language, flag }: About) {
  const t = useTranslator(language);
  const zone = useEventZone();
  if (flag.status === "open") {
    return null;
  }
  return (
    <Stack>
      {flag.resolvedBy === null || flag.resolvedAt === null ? null : (
        <Muted>
          {t("flags.resolvedBy", {
            name: staffShown(flag.resolvedBy, language) ?? "",
            date: formatEventTime(new Date(flag.resolvedAt), zone, language),
          })}
        </Muted>
      )}
      {flag.note === null ? null : <Muted dir="auto">{t("flags.note", { note: flag.note })}</Muted>}
    </Stack>
  );
}

/** The question a chosen action asks. A refusal is said by the page's message, and the case is as it was. */
function Question({
  language,
  question,
  busy,
  cancel,
  go,
}: Readonly<{
  language: Language;
  question: CaseQuestion;
  busy: boolean;
  cancel: () => void;
  go: (note: string) => void;
}>) {
  const t = useTranslator(language);
  return (
    <ConfirmDialog
      language={language}
      title={question.title}
      body={question.body}
      confirmLabel={question.go}
      tone={question.tone}
      noteLabel={question.note ? t("flags.noteLabel") : null}
      busy={busy}
      cancel={cancel}
      confirm={go}
    />
  );
}

/** Asks before each action on the case and carries it out; `done` hears of the ones that close it. */
function useCase(language: Language, api: string, id: string, done: (says: string) => void) {
  const t = useTranslator(language);
  const [asked, setAsked] = useState<CaseAction | null>(null);
  const ending = useDecision(language, api, done, id);
  const staying = useChange(language, api);
  const busy = ending.busy || staying.busy;
  const ask = (flag: FlagDetail | null) => {
    if (asked === null || flag === null) {
      return null;
    }
    const question = caseQuestion(asked, {
      flag,
      name: handleIn(flag.player.username, language),
      t,
    });
    const go = async (note: string) => {
      const call = question.call(note);
      const kept =
        asked === "pause"
          ? await staying.change(call, question.says).then(() => false)
          : await ending.decide(call, question.says);
      if (!kept) {
        setAsked(null);
      }
    };
    return (
      <Question
        language={language}
        question={question}
        busy={busy}
        cancel={() => setAsked(null)}
        go={(note) => void go(note)}
      />
    );
  };
  return { busy, ask: setAsked, question: ask };
}

/** What only the owner may do to whoever an open case is about: what takes something away in red, the ban last. */
const ownerItems = (
  { paused, enrollmentStatus }: FlagDetail,
  t: Translate,
  ask: (action: CaseAction) => void,
): MenuItems => [
  {
    label: t(paused ? "flags.resume" : "flags.pause"),
    icon: "gift",
    danger: !paused,
    select: () => ask("pause"),
  },
  enrollmentStatus !== "banned" && {
    label: t("flags.ban"),
    icon: "blocked",
    danger: true,
    select: () => ask("ban"),
  },
];

/** What the menu of an open case offers once it is read: clearing it once closing it means something else, and the owner's own actions. */
function caseItems(
  flag: FlagDetail | null,
  owner: boolean,
  t: Translate,
  ask: (action: CaseAction) => void,
): MenuItems {
  if (flag?.status !== "open") {
    return [];
  }
  return [
    flag.removals.length > 0 && {
      label: t("flags.clear"),
      icon: "check",
      select: () => ask("clear"),
    },
    ...(owner ? ownerItems(flag, t, ask) : []),
  ];
}

/** Whoever the case is about; the page's own name while a link's case is still on its way. */
function CaseTitle({ language, line }: Readonly<{ language: Language; line: FlagLine | null }>) {
  const t = useTranslator(language);
  return line === null ? t("flags.title") : <bdi>{handleOf(line.player.username, language)}</bdi>;
}

/** Their picture beside that name, once it is known who it is. */
const casePicture = (line: FlagLine | null): ReactNode =>
  line === null ? null : (
    <Avatar
      name={line.player.avatar ?? ""}
      frame={line.player.frame}
      username={line.player.username}
      size={44}
    />
  );

/** What stands in the case's place until it is there. */
function Arriving({
  language,
  failed,
  retry,
}: Readonly<{ language: Language; failed: boolean; retry: () => void }>) {
  const t = useTranslator(language);
  return failed ? (
    <Failed language={language} retry={retry} />
  ) : (
    <Skeleton label={t("common.loading")} />
  );
}

/** What the drawer says beside the name: how the case ended, and what stands against the person now. */
function CaseBadges({ language, flag }: Readonly<{ language: Language; flag: FlagDetail | null }>) {
  const t = useTranslator(language);
  return flag === null ? null : (
    <>
      {flag.status === "open" ? null : <Badge>{t(resolutionKey(flag.resolution))}</Badge>}
      {flag.paused ? <Badge tone="warning">{t("players.redeemPaused")}</Badge> : null}
      {flag.enrollmentStatus === "banned" && flag.resolution !== "banned" ? (
        <Badge tone="warning">{t("players.status.banned")}</Badge>
      ) : null}
    </>
  );
}

/** Why the case is there, how many prizes the desk keeps meanwhile, and how long ago it began. */
const caseFacts = (line: FlagLine, language: Language, t: Translate): readonly ReactNode[] => [
  ...caseReasons(line, language, t),
  line.raisedAt === null ? null : <Ago key="ago" iso={line.raisedAt} language={language} />,
];

/**
 * The two ways on for an open case: clearing it, or taking points back first. Once some were taken back, closing it says
 * so, which the server only takes then.
 */
function CaseFoot({
  language,
  flag,
  busy,
  removing,
  remove,
  ask,
}: About &
  Readonly<{
    busy: boolean;
    /** Whether the person's record is shown. */
    removing: boolean;
    remove: () => void;
    ask: (action: CaseAction) => void;
  }>) {
  const t = useTranslator(language);
  const removed = flag.removals.length > 0;
  return (
    <>
      <Button changes disabled={busy} aria-expanded={removing} onClick={remove}>
        {t("flags.removePoints")}
      </Button>
      <Button
        changes
        variant="primary"
        disabled={busy}
        onClick={() => ask(removed ? "close" : "clear")}
      >
        {t(removed ? "liveOps.closeCase" : "flags.clear")}
      </Button>
    </>
  );
}

/** The case once it is read: how it ended, what it is built on, and the person's record while points are taken back. */
function CaseBody({
  language,
  flag,
  api,
  pages,
  removing,
}: About & Readonly<{ api: string; pages: string; removing: boolean }>) {
  const t = useTranslator(language);
  return (
    <>
      <Ending language={language} flag={flag} />
      <FlagEvidence language={language} flag={flag} pages={pages} />
      {removing && flag.status === "open" ? (
        <DrawerPart title={t("awards.record")} info={infoTip(t, "flags.removeHelp")} arrives>
          <PointsRecord language={language} api={api} player={flag.player} />
        </DrawerPart>
      ) : null}
    </>
  );
}

/**
 * One case of flagged activity (FR-335, FR-336, T-209): what was seen and about whom, and what the team can do about it.
 * The system never acts by itself (ADR-041), so clearing it is the plain way out; taking points back shows the person's
 * record here, and closes the case after that. It reads the case by its id, so a link from elsewhere opens it too. The
 * list that opened it decides what happens after `done`.
 */
export function FlagDrawer({
  language,
  api,
  pages,
  id,
  line,
  owner,
  close,
  done,
}: Readonly<{
  language: Language;
  /** The event's address in the API. */
  api: string;
  /** The address of the event's pages. */
  pages: string;
  id: string;
  /** The case as the list knows it, shown while the rest is read; null when it was opened by a link. */
  line: FlagLine | null;
  owner: boolean;
  close: () => void;
  /** The case is closed; `says` is what to say about it. */
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const read = useCallback((body: unknown) => flagDetailOf(body, language), [language]);
  const { state, reload } = useEventRead(`${api}/flags/${id}`, read, api);
  const [removing, setRemoving] = useState(false);
  const { busy, ask, question } = useCase(language, api, id, done);
  const flag = state.kind === "ready" ? state.value : null;
  const known = flag ?? line;
  return (
    <Drawer
      language={language}
      title={<CaseTitle language={language} line={known} />}
      picture={casePicture(known)}
      state={<CaseBadges language={language} flag={flag} />}
      menu={[
        known !== null && personItem(language, pages, known.player),
        ...caseItems(flag, owner, t, ask),
      ]}
      close={close}
      busy={busy}
      foot={
        flag?.status === "open" ? (
          <CaseFoot
            language={language}
            flag={flag}
            busy={busy}
            removing={removing}
            remove={() => setRemoving(!removing)}
            ask={ask}
          />
        ) : undefined
      }
    >
      {known === null ? null : <Facts facts={caseFacts(known, language, t)} />}
      {flag === null ? (
        <Arriving
          language={language}
          failed={state.kind === "failed"}
          retry={() => void reload()}
        />
      ) : (
        <CaseBody language={language} flag={flag} api={api} pages={pages} removing={removing} />
      )}
      {question(flag)}
    </Drawer>
  );
}
