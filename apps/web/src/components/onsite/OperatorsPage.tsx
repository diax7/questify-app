"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { useAnswered, type Answered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { CodesDialog } from "#src/components/onsite/CodesDialog.tsx";
import { InviteDrawer } from "#src/components/onsite/InviteDrawer.tsx";
import { MessageDrawer } from "#src/components/onsite/MessageDrawer.tsx";
import { OperatorDrawer } from "#src/components/onsite/OperatorDrawer.tsx";
import { SentMessage, TeamDay, TeamNumbers } from "#src/components/onsite/TeamDay.tsx";
import { TeamList } from "#src/components/onsite/TeamList.tsx";
import { useTeam, type TeamReads } from "#src/components/onsite/use-team.ts";
import { useTeamActs, type TeamActs } from "#src/components/onsite/use-team-acts.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { isOpenCode } from "#src/lib/operators.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { PageState } from "#src/ui/PageState.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** What the address names in place of an operator: the message to all of them. */
const MESSAGE = "message";

/** Who is looking, where the event stands, and with that what the page can be asked for. */
function useAsked(reachable: number) {
  const { owner, stage } = useStage();
  const { editing, adding, add, edit, close } = useDrawerAddress();
  const adds = owner && stage !== "over";
  const writes = stage !== "over" && reachable > 0;
  return {
    owner,
    live: stage === "live",
    reachable,
    editing,
    close,
    add: adds ? add : undefined,
    write: writes ? () => edit(MESSAGE) : undefined,
    adding: adding && adds,
  };
}

type Asked = ReturnType<typeof useAsked>;

/** The page's name and what can be done for the whole team; the owner alone adds somebody. */
function Head({
  place,
  asked: { owner, add, write },
  print,
}: Readonly<{
  place: Place;
  asked: Asked;
  /** Shows every code that can still be used, to print them; left out without one. */
  print: (() => void) | undefined;
}>) {
  const { language } = place;
  const t = useTranslator(language);
  const items = [
    write !== undefined && {
      label: t("briefing.title"),
      icon: "megaphone" as const,
      select: write,
    },
    print !== undefined && {
      label: t("operators.print"),
      icon: "scan" as const,
      reads: true,
      select: print,
    },
    explainItem(place, "operators", t),
  ];
  return (
    <PageHeader
      title={t("operators.title")}
      info={infoTip(t, "operators.intro")}
      state={
        <>
          <PageState />
          {owner ? null : <Badge>{t("studio.state.ownerOnly")}</Badge>}
        </>
      }
      primary={
        add === undefined ? undefined : (
          <Button variant="primary" onClick={add}>
            <Icon name="userPlus" />
            {t("studio.empty.operators.action")}
          </Button>
        )
      }
      menu={<RowMenu language={language} items={items} />}
    />
  );
}

/** Nobody works at the stations yet, and no code waits for anybody. */
function Nobody({
  language,
  add,
}: Readonly<{ language: Language; add: (() => void) | undefined }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="op-tools"
      title={t("studio.empty.operators")}
      action={
        <FirstAction icon="userPlus" onClick={add}>
          {t("studio.empty.operators.action")}
        </FirstAction>
      }
    />
  );
}

/** The day in numbers, everybody in one list, and what happened last. */
function Everybody({
  language,
  team: { rows, today, day, limit, more },
  asked: { live, add },
  acts,
}: Readonly<{ language: Language; team: TeamReads; asked: Asked; acts: TeamActs }>) {
  if (rows === null || rows.length === 0) {
    return <Nobody language={language} add={add} />;
  }
  return (
    <>
      {today === null ? null : <TeamNumbers language={language} today={today} live={live} />}
      <TeamList
        language={language}
        rows={rows}
        now={live && today !== null ? today.asOf : null}
        acts={acts}
      />
      <Awaited language={language} read={day}>
        {today === null ? null : (
          <TeamDay language={language} today={today} limit={limit} more={more} />
        )}
      </Awaited>
    </>
  );
}

/** What the address opens over the list: an operator, or a message that was sent. */
function useOpen({ rows, today }: TeamReads, { editing, write, close }: Asked) {
  const line = useOpened(
    (rows ?? []).filter((row) => row.kind === "operator"),
    editing,
  );
  const message = today?.briefings.find(({ id }) => id === editing) ?? null;
  const writing = editing === MESSAGE && write !== undefined;
  const dead = editing !== null && !writing && [line, message].every((one) => one === null);
  useDropDeadLink(rows !== null && dead, close);
  return { line, message, writing };
}

/** The drawer that is open over the list, if any. */
function Opened({
  language,
  api,
  team: { today, stations },
  asked,
  open: { line, message, writing },
  acts,
  busy,
  answered,
  show,
}: Readonly<{
  language: Language;
  api: string;
  team: TeamReads;
  asked: Asked;
  open: ReturnType<typeof useOpen>;
  acts: TeamActs;
  busy: boolean;
  answered: (answer: Answered) => void;
  show: (ids: readonly string[]) => void;
}>) {
  const { close, owner, live, adding, reachable } = asked;
  const form = { language, api, close };
  const says = (text: string) => answered({ says: text });
  if (line !== null) {
    const about = { line, live, stations, acts, owner, busy, asOf: today?.asOf ?? null };
    return <OperatorDrawer key={line.id} {...form} {...about} />;
  }
  if (message !== null) {
    return <SentMessage language={language} message={message} close={close} />;
  }
  if (writing) {
    return <MessageDrawer {...form} reachable={reachable} done={says} />;
  }
  return adding ? (
    <InviteDrawer {...form} made={(ids) => answered({ after: () => show(ids) })} sent={says} />
  ) : null;
}

/**
 * The people at the stations (T-204, FR-901 to FR-909, FR-1720, FR-1844): who they are, what they did today, and the
 * codes and invites that bring somebody new. The owner adds, limits and removes them; an editor sees them, without the
 * codes, and both can write to everybody at once.
 */
export function OperatorsPage(place: Place) {
  const { language } = place;
  const api = eventApi(place);
  const team = useTeam(language, api);
  const asked = useAsked(team.today?.reachable ?? 0);
  const { owner, editing, adding, close } = asked;
  const open = useOpen(team, asked);
  const answered = useAnswered(editing !== null || adding, close);
  const [shown, show] = useState<readonly string[]>([]);
  const { acts, busy, dialog } = useTeamActs({
    language,
    api,
    owner,
    show,
    removed: (says) => answered({ says, next: null }),
  });
  const codes = team.invites.filter(isOpenCode).map(({ id }) => id);
  return (
    <Stack>
      <Head
        place={place}
        asked={asked}
        print={codes.length === 0 ? undefined : () => show(codes)}
      />
      <Awaited language={language} read={team.read}>
        <Everybody language={language} team={team} asked={asked} acts={acts} />
      </Awaited>
      <Opened {...{ language, api, team, asked, open, acts, busy, answered, show }} />
      {shown.length === 0 ? null : (
        <CodesDialog
          language={language}
          shown={shown}
          invites={team.invites}
          read={team.read}
          look={team.look}
          close={() => show([])}
        />
      )}
      {dialog}
    </Stack>
  );
}
