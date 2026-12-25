"use client";

import type { Language } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi, eventPages, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { BoostRow } from "#src/components/run/BoostRow.tsx";
import { DoubleDrawer } from "#src/components/run/DoubleDrawer.tsx";
import { useBoosts, useDeleteBoost, useStopBoost } from "#src/components/run/use-boosts.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { boostsInOrder, type Boost } from "#src/lib/boosts.ts";
import { readRoomSwitches, roomStage } from "#src/lib/room.ts";
import { useNow } from "#src/lib/use-now.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List } from "#src/ui/ListRow.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/**
 * What can be done with double points now: nothing once the event is over, and none can start while the event's switch for
 * them is off.
 */
function useStanding(place: Place) {
  const { state } = useEventRead(eventApi(place), readRoomSwitches, eventApi(place));
  const over = roomStage(useEventInfo()?.facts?.statusNow) === "over";
  const off = state.kind === "ready" && !state.value.boostsOn;
  return { over, off, starts: !over && !off };
}

/** The page's name and its one action: start a boost, or go and turn them on. */
function Head({
  place,
  standing: { over, off, starts },
  add,
}: Readonly<{ place: Place; standing: ReturnType<typeof useStanding>; add: () => void }>) {
  const { language } = place;
  const t = useTranslator(language);
  return (
    <PageHeader
      title={t("boosts.page.title")}
      {...(off && !over ? { state: <Badge>{t("studio.state.off")}</Badge> } : {})}
      primary={
        starts ? (
          <Button variant="primary" onClick={add}>
            <Icon name="bolt" />
            {t("studio.empty.boosts.action")}
          </Button>
        ) : over ? undefined : (
          <ButtonLink href={`${eventPages(place)}/features`}>
            {t("studio.menu.features")}
          </ButtonLink>
        )
      }
    />
  );
}

type BoostRead = ReturnType<typeof useBoosts>;

/** There are none, and the way to start one while that is possible. */
function NoBoosts({
  language,
  add,
}: Readonly<{ language: Language; add: (() => void) | undefined }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="bolt"
      title={t("studio.empty.boosts")}
      action={
        <FirstAction icon="bolt" onClick={add}>
          {t("studio.empty.boosts.action")}
        </FirstAction>
      }
    />
  );
}

/** The rows in their order, by a clock that never stands behind the answer they came with. */
function rowsOf({ state }: BoostRead, clock: number) {
  if (state.kind !== "ready") {
    return { now: clock, rows: [] };
  }
  const now = Math.max(clock, state.at.getTime());
  return { now, rows: boostsInOrder(state.value, now) };
}

/** What can be done with one boost from its menu; nothing for one that has started, and nothing once the event is over. */
type MenuOf = (boost: Boost | null) => MenuItems;

/** One row for each, with Stop in it while it runs. One that has not started opens its form. */
function BoostList({
  place,
  rows,
  add,
  now,
  over,
  menuOf,
  hrefOf,
}: Readonly<{
  place: Place;
  rows: readonly Boost[];
  /** Starts one; left out while none can start. */
  add: (() => void) | undefined;
  now: number;
  over: boolean;
  menuOf: MenuOf;
  hrefOf: (boost: Boost) => string | undefined;
}>) {
  const { language } = place;
  const { busy, stop, dialog } = useStopBoost(language, eventApi(place));
  return rows.length === 0 ? (
    <NoBoosts language={language} add={add} />
  ) : (
    <>
      <List>
        {rows.map((boost) => (
          <BoostRow
            key={boost.id}
            language={language}
            boost={boost}
            now={now}
            busy={busy}
            stop={over ? undefined : stop}
            href={hrefOf(boost)}
            menu={menuOf(boost)}
          />
        ))}
      </List>
      {dialog}
    </>
  );
}

/**
 * The event's double points (T-307, FR-252): what runs now, what is still to come and what is over, with how often each
 * has paid. One that has not started can be changed or deleted, one that runs can only be stopped.
 */
export function BoostsPage(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const { over, off, starts } = useStanding(place);
  const { editing, adding, editHref, add, close } = useDrawerAddress();
  const { say } = useToast();
  const boosts = useBoosts(api);
  const { now, rows } = rowsOf(boosts, useNow() ?? 0);
  const canChange = (boost: Boost) => boost.editable && !over;
  const opened = useOpened(rows.filter(canChange), editing);
  const open = opened !== null || (adding && starts);
  const answered = useAnswered(open, close);
  const done = (says: string) => (open ? answered({ says, settled: true }) : say(says));
  const deletes = useDeleteBoost(language, api, done);
  useDropDeadLink(boosts.state.kind === "ready" && editing !== null && opened === null, close);
  const menuOf: MenuOf = (boost) => [
    boost !== null &&
      canChange(boost) && {
        label: t("boosts.page.delete"),
        icon: "trash",
        danger: true,
        select: () => deletes.remove(boost),
      },
  ];
  return (
    <Stack>
      <Head place={place} standing={{ over, off, starts }} add={add} />
      <Awaited language={language} read={boosts}>
        <BoostList
          place={place}
          rows={rows}
          add={starts ? add : undefined}
          now={now}
          over={over}
          menuOf={menuOf}
          hrefOf={(boost) => (canChange(boost) ? editHref(boost.id) : undefined)}
        />
      </Awaited>
      {open ? (
        <DoubleDrawer
          key={String(editing)}
          language={language}
          api={api}
          boost={opened}
          menu={menuOf(opened)}
          close={close}
          done={done}
        />
      ) : null}
      {deletes.dialog}
    </Stack>
  );
}
