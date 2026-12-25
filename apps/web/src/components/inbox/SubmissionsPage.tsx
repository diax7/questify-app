"use client";

import type { Language } from "@questify/shared";
import { useEffect, useState } from "react";
import { Ago } from "#src/components/inbox/Ago.tsx";
import { AllClear } from "#src/components/inbox/AllClear.tsx";
import {
  pointsFact,
  SubmissionBadges,
  SubmissionDrawer,
} from "#src/components/inbox/SubmissionDrawer.tsx";
import { actionId, useAnswered, useNext } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { EventList } from "#src/components/organizer/EventList.tsx";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { previewOf, quoted } from "#src/lib/inbox.ts";
import type { Translate } from "#src/lib/language.ts";
import { handleOf } from "#src/lib/players.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { textFor } from "#src/lib/quests.ts";
import {
  FILTERS,
  SEEN_MOST,
  filterFrom,
  filterKey,
  photoRanOut,
  readSubmissions,
  type QueueItem,
} from "#src/lib/submissions.ts";
import { useFocusBack } from "#src/lib/use-focus-back.ts";
import { usePages, type PagedList } from "#src/lib/use-pages.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RemotePhoto } from "#src/ui/RemotePhoto.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** What stands before a submission: the photo itself, a letter for a written answer, a sign for a photo nobody can see. */
function leadOf({ id, kind, photoUrl, photoSmallUrl }: QueueItem, t: Translate) {
  if (kind !== "photo") {
    return { art: "quest-submission" as const };
  }
  return typeof photoUrl === "string"
    ? {
        picture: (
          <RemotePhoto
            square={44}
            photoId={id}
            src={photoSmallUrl ?? photoUrl}
            alt={t("photo.alt")}
            expired={<Icon name="eyeOff" />}
          />
        ),
      }
    : { icon: "eyeOff" as const };
}

/** One submission in a list; its name and its button open the same drawer. */
export function SubmissionRow({
  language,
  item,
  rowKey,
  href,
  open,
}: Readonly<{
  language: Language;
  item: QueueItem;
  /** The submission's key in the list it stands in, for the focus after a decision. */
  rowKey: string;
  href: string;
  open: () => void;
}>) {
  const t = useTranslator(language);
  const name = handleOf(item.username, language);
  return (
    <ListRow
      language={language}
      {...leadOf(item, t)}
      title={name}
      href={href}
      state={<SubmissionBadges language={language} item={item} />}
      facts={[
        textFor(item.questTitle, language),
        item.kind === "photo" && typeof item.photoUrl !== "string" ? t("liveOps.photo") : null,
        pointsFact(item.points, language),
      ]}
      figure={<Ago iso={item.reviewedAt ?? item.createdAt} language={language} />}
      quote={item.text === null ? undefined : quoted(previewOf(item.text), language)}
      action={
        item.status === "pending" ? (
          <Button
            changes
            size="sm"
            id={actionId(rowKey)}
            aria-label={t("liveOps.rowAction", { action: t("liveOps.review"), name })}
            onClick={open}
          >
            {t("liveOps.review")}
          </Button>
        ) : undefined
      }
    />
  );
}

/**
 * "Mark these as read" over the auto-approved ones: they leave the list at once, since a read mark pays and grants
 * nothing, and come back when the server says no (`docs/PERFORMANCE_AUDIT.md`, 10). The button goes with the last of
 * them, so `done` puts the focus somewhere that stays.
 */
function MarkRead({
  language,
  api,
  ids,
  drop,
  done,
}: Readonly<{
  language: Language;
  api: string;
  ids: readonly string[];
  drop: (ids: readonly string[]) => () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const refuse = useRefusal(language);
  const { say } = useToast();
  const [busy, setBusy] = useState(false);
  const pressed = useFocusBack(busy);
  const mark = async () => {
    const read = ids.slice(0, SEEN_MOST);
    const all = read.length === ids.length;
    const putBack = drop(read);
    pressed();
    setBusy(true);
    const result = await requestJson("POST", `${api}/submissions/seen`, { ids: read });
    setBusy(false);
    if (result.ok) {
      (all ? done : say)(t("liveOps.markedRead"));
    } else {
      putBack();
      refuse(result);
    }
  };
  return ids.length === 0 && !busy ? null : (
    <Button changes disabled={busy} aria-busy={busy} onClick={() => void mark()}>
      {t("submissions.markSeen")}
    </Button>
  );
}

/** Reads the list again when the photo that is opened has a link that ran out: a long list does not do it by itself. */
function useFreshPhoto(opened: QueueItem | null, reload: () => void): void {
  const id = opened?.id;
  useEffect(() => {
    if (opened !== null && photoRanOut(opened, Date.now())) {
      reload();
    }
    // Once for each photo that is opened: the read itself brings another link and another `opened`.
  }, [id]);
}

/**
 * What the list does with a decision: the drawer turns to the next one, or closes after the last. Among the reviewed
 * ones, where something was taken back, it closes and the row stays.
 */
function useDecided(
  list: PagedList<QueueItem, unknown>,
  rows: readonly QueueItem[],
  drawer: ReturnType<typeof useDrawerAddress>,
  stays: boolean,
) {
  const { say } = useToast();
  const answered = useAnswered(drawer.editing !== null, drawer.close);
  const after = useNext(
    rows.map(({ id }) => id),
    drawer.editing,
  );
  const done = (item: QueueItem, says: string) => {
    if (stays) {
      answered({ says });
      return;
    }
    const next = after(item.id);
    list.drop([item.id]);
    if (next === null) {
      answered({ says, next });
    } else {
      say(says);
      drawer.turnTo(next);
    }
  };
  return { done, allRead: (says: string) => answered({ says, next: null }) };
}

/**
 * The event's submissions for its team (T-301, FR-324 to FR-328): the waiting ones oldest first, the auto-approved ones
 * not yet read (ADR-187), the waiting ones with a listed word (FR-1628), and the reviewed ones newest first. A row opens
 * it beside the list; after a decision the drawer turns to the next one, so a batch is one press each.
 */
export function SubmissionsPage({
  language,
  organizerId,
  eventId,
}: Readonly<{ language: Language; organizerId: string; eventId: string }>) {
  const t = useTranslator(language);
  const api = `/v1/organizers/${organizerId}/events/${eventId}`;
  const filter = useListFilter();
  const queue = filterFrom(filter.show);
  const list = usePages({
    path: `${api}/submissions?filter=${queue}`,
    read: readSubmissions,
    under: api,
  });
  const drawer = useDrawerAddress();
  const rows = list.pages.kind === "ready" ? list.pages.rows : [];
  const opened = useOpened(rows, drawer.editing);
  const { done, allRead } = useDecided(list, rows, drawer, queue === "done");
  useFreshPhoto(opened, () => void list.reload());
  useDropDeadLink(
    list.pages.kind === "ready" && drawer.editing !== null && opened === null,
    drawer.close,
  );
  return (
    <Stack as="section" aria-labelledby="submissions-title">
      <PageHeader titleId="submissions-title" title={t("submissions.title")} />
      <ListToolbar
        language={language}
        list={filter}
        total={0}
        filters={FILTERS.map((name) => ({
          key: name === "pending" ? "all" : name,
          label: t(filterKey(name)),
        }))}
        action={
          queue === "unseen" ? (
            <MarkRead
              language={language}
              api={api}
              ids={rows.map(({ id }) => id)}
              drop={list.drop}
              done={allRead}
            />
          ) : undefined
        }
      />
      <EventList
        language={language}
        list={list}
        empty={
          queue === "done" ? (
            <NoMatch language={language} list={filter} />
          ) : (
            <AllClear language={language} />
          )
        }
      >
        <List label={t(filterKey(queue))}>
          {rows.map((item) => (
            <SubmissionRow
              key={item.id}
              language={language}
              item={item}
              rowKey={item.id}
              href={drawer.editHref(item.id)}
              open={() => drawer.edit(item.id)}
            />
          ))}
        </List>
      </EventList>
      {opened === null ? null : (
        <SubmissionDrawer
          language={language}
          api={api}
          pages={`/${language}/organizers/${organizerId}/events/${eventId}`}
          item={opened}
          close={drawer.close}
          done={(says) => done(opened, says)}
        />
      )}
    </Stack>
  );
}
