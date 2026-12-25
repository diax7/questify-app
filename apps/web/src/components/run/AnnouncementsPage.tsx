"use client";

import {
  ANNOUNCEMENT_RATE,
  ANNOUNCEMENT_STATES,
  formatNumber,
  type AnnouncementView,
  type Language,
} from "@questify/shared";
import type { ReactNode } from "react";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { EventList } from "#src/components/organizer/EventList.tsx";
import { eventApi, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { PushDefaultsPanel } from "#src/components/PushDefaultsPanel.tsx";
import { AnnounceDrawer } from "#src/components/run/AnnounceDrawer.tsx";
import { AnnouncementDrawer } from "#src/components/run/AnnouncementDrawer.tsx";
import { AnnouncementRow } from "#src/components/run/AnnouncementRow.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { ANNOUNCEMENTS_MOST, inLanguage, readAnnouncements } from "#src/lib/announcements.ts";
import { findsText } from "#src/lib/find-text.ts";
import { roomStage } from "#src/lib/room.ts";
import { joinPages, usePages, type PagedList } from "#src/lib/use-pages.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { InfoTip } from "#src/ui/InfoTip.tsx";
import { List } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, SEARCH_FROM, useListFilter } from "#src/ui/ListToolbar.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** One that is on its way changes by itself: it goes out, and it reaches more and more people. */
const EVERY_MS = 15_000;

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

const asIs = (next: string): string => next;

/** What is still to come, soonest first, then what went out, latest first. The API keeps them apart. */
function useAnnouncements(api: string) {
  const shared = { read: readAnnouncements, under: api, everyMs: EVERY_MS };
  const coming = usePages({
    ...shared,
    path: `${api}/announcements?pending=true`,
    most: ANNOUNCEMENTS_MOST,
    after: asIs,
  });
  const past = usePages({ ...shared, path: `${api}/announcements` });
  const list: PagedList<AnnouncementView, null> = {
    ...coming,
    pages: joinPages(coming.pages, past.pages),
    reload: async () => {
      await Promise.all([coming.reload(), past.reload()]);
    },
  };
  return { list, rows: list.pages.kind === "ready" ? list.pages.rows : [] };
}

/** Cancels one that has not gone out: it asks first, and `done` hears that it is gone. */
function useCancel(language: Language, api: string, done: (one: AnnouncementView) => void) {
  const t = useTranslator(language);
  const { busy, send } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const cancel = (one: AnnouncementView) =>
    ask({
      title: t("announcements.page.cancelTitle"),
      body: inLanguage(one, language).title,
      confirmLabel: t("announcements.page.cancel"),
      tone: "danger",
      run: async () => {
        const path = `/announcements/${one.id}/cancel`;
        if ((await send({ method: "POST", path, payload: {} })) !== null) {
          done(one);
        }
      },
    });
  return { busy, cancel, dialog };
}

/** The page's name with what may be sent an hour and a day, its main action and the way to the guided setup. */
function Head({ place, add }: Readonly<{ place: Place; add: (() => void) | undefined }>) {
  const { language } = place;
  const t = useTranslator(language);
  return (
    <PageHeader
      title={t("announcements.page.title")}
      info={
        <InfoTip label={t("common.info")}>
          {t("announcements.page.limits", {
            perHour: formatNumber(ANNOUNCEMENT_RATE.perHour, language),
            perDay: formatNumber(ANNOUNCEMENT_RATE.perDay, language),
          })}
        </InfoTip>
      }
      primary={
        add === undefined ? undefined : (
          <Button variant="primary" onClick={add}>
            <Icon name="megaphone" />
            {t("studio.announce")}
          </Button>
        )
      }
      menu={<RowMenu language={language} items={[explainItem(place, "announcements", t)]} />}
    />
  );
}

/** Nothing was announced yet; `add` opens the form while something can still be sent. */
function NoneYet({
  language,
  add,
}: Readonly<{ language: Language; add: (() => void) | undefined }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="horn"
      title={t("studio.empty.announcements")}
      action={
        <FirstAction icon="megaphone" onClick={add}>
          {t("studio.announce")}
        </FirstAction>
      }
    />
  );
}

/** The announcements with their search and their filters by state. */
function Announcements({
  language,
  all,
  row,
  children,
}: Readonly<{
  language: Language;
  all: readonly AnnouncementView[];
  row: (one: AnnouncementView) => ReactNode;
  /** Puts what stands around a list (its shape while it loads, its failure) around the rows. */
  children: (rows: ReactNode) => ReactNode;
}>) {
  const t = useTranslator(language);
  const filter = useListFilter();
  const found = all.filter(({ titleAr, titleEn, bodyAr, bodyEn }) =>
    findsText(filter.query, [titleAr, titleEn, bodyAr, bodyEn]),
  );
  const shown = found.filter(({ status }) => filter.show === "all" || status === filter.show);
  const chips = [
    { key: "all", label: t("studio.list.all"), count: found.length },
    ...ANNOUNCEMENT_STATES.map((state) => ({
      key: state,
      label: t(`announcements.page.status.${state}`),
      count: found.filter(({ status }) => status === state).length,
    })),
  ];
  return (
    <>
      <ListToolbar
        language={language}
        list={filter}
        total={all.length}
        filters={all.length >= SEARCH_FROM || filter.active ? chips : []}
      />
      {children(
        shown.length === 0 && all.length > 0 ? (
          <NoMatch language={language} list={filter} />
        ) : (
          <List>{shown.map(row)}</List>
        ),
      )}
    </>
  );
}

/** It has not gone out, so it can still be called off. */
const waits = ({ status }: AnnouncementView): boolean => status === "scheduled";

/** What is open over the list: one announcement, or the form for a new one. */
function Opened({
  place,
  open,
  one,
  adding,
  cancelling,
  close,
  answered,
}: Readonly<{
  place: Place;
  /** The event is not over: something can still be sent or called off. */
  open: boolean;
  one: AnnouncementView | null;
  adding: boolean;
  cancelling: ReturnType<typeof useCancel>;
  close: () => void;
  answered: (answer: Readonly<{ says: string }>) => void;
}>) {
  const { language } = place;
  const { busy, cancel } = cancelling;
  if (one !== null) {
    return (
      <AnnouncementDrawer
        key={one.id}
        language={language}
        one={one}
        busy={busy}
        cancel={open && waits(one) ? () => cancel(one) : undefined}
        close={close}
      />
    );
  }
  return adding && open ? (
    <AnnounceDrawer
      language={language}
      api={eventApi(place)}
      close={close}
      done={(says) => answered({ says })}
    />
  ) : null;
}

/**
 * The event's announcements (FR-1107, FR-1108): what is still to go out, soonest first, and what went out, latest first,
 * with how many it has reached. Once the event is over they can only be read.
 */
export function AnnouncementsPage(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const open = roomStage(useEventInfo()?.facts?.statusNow) !== "over";
  const { editing, adding, editHref, add, close } = useDrawerAddress();
  const { say } = useToast();
  const { list, rows } = useAnnouncements(api);
  const opened = useOpened(rows, editing);
  const answered = useAnswered(editing !== null || adding, close);
  const cancelling = useCancel(language, api, ({ id }) => {
    const says = t("announcements.page.cancelled");
    list.drop([id]);
    if (editing === null) {
      say(says);
    } else {
      answered({ says });
    }
  });
  useDropDeadLink(list.pages.kind === "ready" && editing !== null && opened === null, close);
  return (
    <Stack>
      <Head place={place} add={open ? add : undefined} />
      <Announcements
        language={language}
        all={rows}
        row={(one) => (
          <AnnouncementRow
            key={one.id}
            language={language}
            one={one}
            href={editHref(one.id)}
            cancel={open && waits(one) ? cancelling.cancel : undefined}
          />
        )}
      >
        {(shown) => (
          <EventList
            language={language}
            list={list}
            empty={<NoneYet language={language} add={open ? add : undefined} />}
          >
            {shown}
          </EventList>
        )}
      </Announcements>
      {open ? <PushDefaultsPanel language={language} path={`${api}/push-defaults`} /> : null}
      <Opened
        place={place}
        open={open}
        one={opened}
        adding={adding}
        cancelling={cancelling}
        close={close}
        answered={answered}
      />
      {cancelling.dialog}
    </Stack>
  );
}
