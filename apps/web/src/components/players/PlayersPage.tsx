"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import {
  AcceptAll,
  RequestRow,
  useAcceptAll,
  useRequestAnswers,
  type AcceptingAll,
  type RequestAnswers,
} from "#src/components/inbox/JoinRequests.tsx";
import { useAnswered, useNext } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { EventList } from "#src/components/organizer/EventList.tsx";
import {
  eventApi,
  eventPages,
  useEventInfo,
  useWaits,
} from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { GiveDrawer } from "#src/components/players/GiveDrawer.tsx";
import { PlayerDrawer } from "#src/components/players/PlayerDrawer.tsx";
import { PlayerRow, type PlayerActs } from "#src/components/players/PlayerRow.tsx";
import { useCanGive } from "#src/components/players/use-can-give.ts";
import { usePerson } from "#src/components/players/use-person.ts";
import { useStanding } from "#src/components/players/use-standing.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { controlViewOf } from "#src/lib/control-room.ts";
import {
  mayReceive,
  nameTyped,
  playersPath,
  readPlayers,
  type EventPlayer,
} from "#src/lib/event-players.ts";
import type { Person } from "#src/lib/give.ts";
import { readRequests, type JoinRequest } from "#src/lib/join-requests.ts";
import { roomStage } from "#src/lib/room.ts";
import { useLater } from "#src/lib/use-later.ts";
import { usePages, type PagedList, type Pages } from "#src/lib/use-pages.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, SEARCH_FROM, useListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Section, Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** Typing goes on for a moment before anybody is looked up. */
const PAUSE_MS = 300;
const COUNT_MS = 60_000;

/** How many have joined, and how many can. */
function Joined({ language, api }: Readonly<{ language: Language; api: string }>) {
  const t = useTranslator(language);
  const { state } = useEventRead(`${api}/control`, controlViewOf, api, COUNT_MS);
  if (state.kind !== "ready") {
    // The line keeps its place until the number is there.
    return <>&nbsp;</>;
  }
  const { counts, limit } = state.value;
  const count = formatNumber(counts.players, language);
  const of = limit === null ? null : { count, max: formatNumber(limit, language) };
  return (
    <span>
      {t("studio.joined")}: {of === null ? count : t("submission.counter", of)}
    </span>
  );
}

/** The page's name with how many people there are, and points for somebody while they can be given. */
function Head({ place, give }: Readonly<{ place: Place; give: (() => void) | undefined }>) {
  const { language } = place;
  const t = useTranslator(language);
  return (
    <PageHeader
      title={t("studio.menu.players")}
      meta={<Joined language={language} api={eventApi(place)} />}
      primary={
        give === undefined ? undefined : (
          <Button variant="primary" onClick={give}>
            <Icon name="award" />
            {t("studio.menu.give")}
          </Button>
        )
      }
    />
  );
}

/** Who asked to join and waits for the team (FR-1819, FR-1821), over those who are in. Nothing while nobody waits. */
function Requests({
  language,
  pages,
  list,
  waiting,
  answers,
  all,
}: Readonly<{
  language: Language;
  pages: string;
  list: PagedList<JoinRequest, Readonly<{ pending: number }>>;
  waiting: readonly JoinRequest[];
  answers: RequestAnswers;
  all: AcceptingAll;
}>) {
  const t = useTranslator(language);
  return waiting.length === 0 ? null : (
    <Section
      title={t("requests.title")}
      actions={waiting.length < 2 ? undefined : <AcceptAll language={language} all={all} />}
    >
      <EventList language={language} list={list} empty={null}>
        <List label={t("requests.title")}>
          {waiting.map((request) => (
            <RequestRow
              key={request.id}
              language={language}
              pages={pages}
              request={request}
              rowKey={request.id}
              answers={answers}
            />
          ))}
        </List>
      </EventList>
    </Section>
  );
}

const rowsOf = <Row, Extra>(pages: Pages<Row, Extra>): readonly Row[] =>
  pages.kind === "ready" ? pages.rows : [];

/** The list without those who wait for an answer: they stand over it. */
const withoutWaiting = (pages: Pages<EventPlayer, null>): Pages<EventPlayer, null> =>
  pages.kind === "ready"
    ? { ...pages, rows: pages.rows.filter(({ status }) => status !== "pending") }
    : pages;

/** The filter of the list: those with an open case. */
const FLAGGED = "flagged";

/**
 * The people of the event. Those who wait to be let in stand apart, over the rest; a search and the filter look through
 * all of them. The search stays out of the page's address: names of people never go into one.
 */
function usePeople(api: string) {
  const filter = useListFilter({ personal: true });
  const flagged = filter.show === FLAGGED;
  const name = useLater(nameTyped(filter.query), PAUSE_MS);
  const requests = usePages({ path: `${api}/join-requests`, read: readRequests, under: api });
  const path = playersPath(api, name, flagged);
  const all = usePages({ path, read: readPlayers, under: api, keep: true });
  const narrowed = flagged || name !== "";
  const waiting = narrowed ? [] : rowsOf(requests.pages);
  return {
    filter,
    narrowed,
    requests,
    waiting,
    all: rowsOf(all.pages),
    ready: all.pages.kind !== "loading",
    list: waiting.length === 0 ? all : { ...all, pages: withoutWaiting(all.pages) },
  };
}

/** Whoever the address names: one of the rows, or else read alone, which goes on when they leave the rows while open. */
function useNamed(api: string, { all, ready }: ReturnType<typeof usePeople>, id: string | null) {
  const row = useOpened(all, id);
  const listed = all.some((one) => one.id === id);
  const far = usePerson(api, ready && !listed ? id : null);
  return {
    player: listed ? row : (far.player ?? row),
    read: far,
    nobody: far.state.kind === "ready" && far.player === null,
  };
}

/** The search and the filter over the list, and what stands in its place when they find nobody or nobody is there yet. */
function People({
  language,
  people: { filter, narrowed, list },
  share,
  children,
}: Readonly<{
  language: Language;
  people: ReturnType<typeof usePeople>;
  /** Where the event's link is shared; left out once nobody can join any more. */
  share: string | undefined;
  children: ReactNode;
}>) {
  const t = useTranslator(language);
  // The filter is there once somebody has an open case; how many cases that is says the menu, not how many people.
  const cases = useWaits()["flags"] ?? 0;
  return (
    <>
      <ListToolbar
        language={language}
        list={filter}
        total={filter.active ? SEARCH_FROM : rowsOf(list.pages).length}
        filters={[
          { key: "all", label: t("studio.list.all") },
          { key: FLAGGED, label: t("studio.menu.flagged"), count: cases === 0 ? 0 : undefined },
        ]}
        searchLabel={t("players.search")}
      />
      <EventList
        language={language}
        list={list}
        empty={
          narrowed ? (
            <NoMatch language={language} list={filter} />
          ) : (
            <StateView
              art="guide-wave"
              title={t("studio.empty.players")}
              action={
                share === undefined ? undefined : (
                  <ButtonLink href={share}>{t("studio.row.share")}</ButtonLink>
                )
              }
            />
          )
        }
      >
        {children}
      </EventList>
    </>
  );
}

type DrawerAddress = ReturnType<typeof useDrawerAddress>;
type Say = ReturnType<typeof useAnswered>;

/** The name in somebody's row takes the focus once the button beside it has done its work and is gone. */
const focusRow = (id: string) =>
  document.querySelector<HTMLElement>(`main li a[href*="edit=${id}"]`)?.focus();

/**
 * Letting people in, or not. After an answer to a request the next one takes the focus; somebody who had been turned down
 * stays in the list, and so does the focus.
 */
function useLettingIn(
  language: Language,
  api: string,
  { waiting, requests }: ReturnType<typeof usePeople>,
  { editing }: DrawerAddress,
  answered: Say,
): RequestAnswers {
  const next = useNext(
    waiting.map(({ id }) => id),
    editing,
  );
  return useRequestAnswers(language, api, (id, says) => {
    if (waiting.some((request) => request.id === id)) {
      answered({ says, next: next(id) });
      requests.drop([id]);
      return;
    }
    answered({ says });
    if (editing === null) {
      focusRow(id);
    }
  });
}

/** The form for giving points: about one of them, over whatever is open, or about whoever is chosen in it (`?new=1`). */
function useGifts(
  language: Language,
  api: string,
  { adding, close }: DrawerAddress,
  answered: Say,
): Readonly<{ gives: boolean; give: PlayerActs["give"]; form: ReactNode }> {
  const { say } = useToast();
  const gives = useCanGive(api);
  const [to, setTo] = useState<Person | null>(null);
  const give = ({ id, username, avatar }: EventPlayer) =>
    setTo({ enrollmentId: id, username, avatar });
  if (to === null) {
    const open = adding && gives;
    const done = (says: string) => answered({ says });
    const form = <GiveDrawer language={language} api={api} close={close} done={done} />;
    return { gives, give, form: open ? form : null };
  }
  const form = (
    <GiveDrawer
      language={language}
      api={api}
      person={to}
      close={() => setTo(null)}
      done={(says) => {
        setTo(null);
        say(says);
      }}
    />
  );
  return { gives, give, form };
}

/**
 * The event's people (T-208, T-218, OD-47): who waits to be let in, then everybody with their points. A row opens the
 * person: where the points came from, what they answered, and points by hand (FR-308). Banning is the owner's, last in
 * the menu.
 */
export function PlayersPage(place: Place) {
  const { language } = place;
  const api = eventApi(place);
  const pages = eventPages(place);
  const info = useEventInfo();
  const now = info?.facts?.statusNow;
  const drawer = useDrawerAddress();
  const { editing, adding, add, editHref, close } = drawer;
  const people = usePeople(api);
  const { player, read, nobody } = useNamed(api, people, editing);
  useDropDeadLink(nobody, close);
  const answered = useAnswered(editing !== null || adding, close);
  const answers = useLettingIn(language, api, people, drawer, answered);
  const all = useAcceptAll(language, api, (says) => answered({ says, next: null }));
  const { gives, give, form } = useGifts(language, api, drawer, answered);
  const standing = useStanding(language, api, info?.owner === true);
  const acts: PlayerActs = {
    pages,
    gives: (one) => mayReceive(one, now),
    give,
    answers,
    standing: standing.itemsFor,
  };
  return (
    <Stack>
      <Head place={place} give={gives ? add : undefined} />
      <Requests
        language={language}
        pages={pages}
        list={people.requests}
        waiting={people.waiting}
        answers={answers}
        all={all}
      />
      <People
        language={language}
        people={people}
        share={roomStage(now) === "over" ? undefined : `${pages}/joining`}
      >
        <List>
          {rowsOf(people.list.pages).map((one) => (
            <PlayerRow
              key={one.id}
              language={language}
              player={one}
              href={editHref(one.id)}
              acts={acts}
            />
          ))}
        </List>
      </People>
      {editing === null ? null : (
        <PlayerDrawer
          language={language}
          api={api}
          player={player}
          read={read}
          acts={acts}
          close={close}
        />
      )}
      {form}
      {all.dialog}
      {standing.dialog}
    </Stack>
  );
}
