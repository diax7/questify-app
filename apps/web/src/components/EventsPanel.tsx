"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { EventChip } from "#src/components/event/EventChip.tsx";
import { EventCover } from "#src/components/event/EventCover.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { STATUSES, byState } from "#src/lib/event-order.ts";
import {
  isSuspended,
  nameFor,
  readEvents,
  standingUnder,
  type EventView,
} from "#src/lib/events.ts";
import { findsText } from "#src/lib/find-text.ts";
import { translatorFor } from "#src/lib/language.ts";
import { ROW_STEP } from "#src/lib/overview.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { saysEnded } from "#src/lib/session-ended.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { daysText } from "#src/lib/spans.ts";
import type { Suspension } from "#src/lib/staff-api.ts";
import { useConsoleRead, type ConsoleRead } from "#src/lib/use-console-read.ts";
import { useKeptFocus } from "#src/lib/use-kept-focus.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type RowsProps = Readonly<{
  language: Language;
  organizerId: string;
  /** The address of the list; an event's pages are under it. */
  pages: string;
  canCreate: boolean;
  remove: (event: EventView) => void;
}>;

/**
 * One event: the whole row opens it; its button is the one thing people do with an event in this state (OD-25). A suspended
 * event is only opened: its page says why, and whom to ask.
 */
function EventRow({
  language,
  organizerId,
  pages,
  canCreate,
  remove,
  event,
}: RowsProps & Readonly<{ event: EventView }>) {
  const t = translatorFor(language);
  const name = nameFor(event, language);
  const suspended = isSuspended(event);
  const changes = !useReadOnly() && !suspended;
  const step = suspended ? null : ROW_STEP[event.statusNow];
  return (
    <ListRow
      language={language}
      picture={
        <EventCover
          organizerId={organizerId}
          eventId={event.id}
          name={event.name}
          banner={event.branding?.banner}
          lazy
        />
      }
      title={name}
      href={`${pages}/${event.id}`}
      state={<EventChip language={language} event={event} />}
      facts={[daysText(event, language), t(`events.kind.${event.kind}`)]}
      action={
        step === null ? undefined : (
          <ButtonLink
            size="sm"
            href={`${pages}/${event.id}${step.path}`}
            aria-label={`${t(step.says)}: ${name}`}
          >
            {t(step.says)}
          </ButtonLink>
        )
      }
      menu={
        changes
          ? [
              canCreate && {
                label: t("studio.row.copy"),
                icon: "copy",
                href: `${pages}/new?step=basics&copy=${event.id}`,
                changes: true,
              },
              event.statusNow === "draft" && {
                label: t("studio.row.delete"),
                icon: "trash",
                danger: true,
                select: () => remove(event),
              },
            ]
          : []
      }
    />
  );
}

/** The rows, with a filter by state and a search by name or join code. */
function EventRows({ events, ...rows }: RowsProps & Readonly<{ events: readonly EventView[] }>) {
  const { language } = rows;
  const t = translatorFor(language);
  const list = useListFilter();
  const count = (status: (typeof STATUSES)[number]) =>
    events.filter(({ statusNow }) => statusNow === status).length;
  const several = STATUSES.filter((status) => count(status) > 0).length > 1;
  const shown = events.filter(
    ({ statusNow, name, joinCode }) =>
      (list.show === "all" || list.show === statusNow) &&
      findsText(list.query, [name.ar, name.en, joinCode]),
  );
  return (
    <>
      <ListToolbar
        language={language}
        list={list}
        total={events.length}
        filters={
          several
            ? [
                { key: "all", label: t("studio.list.all"), count: events.length },
                ...STATUSES.map((status) => ({
                  key: status,
                  label: t(`events.status.${status}`),
                  count: count(status),
                })),
              ]
            : []
        }
      />
      {shown.length === 0 ? (
        <NoMatch language={language} list={list} />
      ) : (
        <List label={t("events.title")}>
          {shown.map((event) => (
            <EventRow key={event.id} {...rows} event={event} />
          ))}
        </List>
      )}
    </>
  );
}

/** Deletes a draft after asking (FR-1031), then reads the list again before the dialog closes. */
function useDeleteDraft(language: Language, api: string, again: () => Promise<void>) {
  const t = translatorFor(language);
  const toast = useToast();
  const { ask, dialog } = useConfirmation(language);
  const remove = (event: EventView) =>
    ask({
      title: t("events.deleteTitle"),
      body: t("events.deleteBody", { name: nameFor(event, language) }),
      confirmLabel: t("events.delete"),
      tone: "danger",
      run: async () => {
        const result = await requestJson("DELETE", `${api}/${event.id}`);
        if (result.ok) {
          await again();
          toast.say(t("studio.toast.deleted"));
        } else if (!saysEnded(result.status ?? 0, result.body)) {
          toast.failed(describeProblem(result.body, language, t).text);
        }
      },
    });
  return { remove, dialog };
}

type Events = ConsoleRead<readonly EventView[]>;

/** What stands under the page's header: the rows, or their shape, their failure, or that there are none yet. */
function Body({
  state,
  suspension,
  reload,
  create,
  ...rows
}: RowsProps &
  Readonly<{
    state: Events;
    suspension: Suspension | null;
    reload: () => void;
    create: ReactNode;
  }>) {
  const { language, canCreate } = rows;
  const t = translatorFor(language);
  if (state.kind === "loading") {
    return <Skeleton label={t("common.loading")} />;
  }
  if (state.kind === "failed") {
    return <Failed language={language} retry={reload} />;
  }
  return state.value.length === 0 ? (
    <StateView
      art="lantern-unlit"
      title={t(canCreate ? "events.none" : "studio.empty.assigned")}
      action={create}
    />
  ) : (
    <EventRows {...rows} events={byState(standingUnder(suspension, state.value), Date.now())} />
  );
}

/**
 * An organizer's events (FR-1001, OD-25), what runs now first, each with its state at this moment and its days in its own
 * zone (FR-1728). An editor limited to chosen events sees only those; the API decides. A new event and a copy both need
 * access to all events.
 */
export function EventsPanel({
  language,
  organizerId,
  canCreate,
  suspension,
}: Readonly<{
  language: Language;
  organizerId: string;
  canCreate: boolean;
  /** Questify's suspension of the organizer as a whole. */
  suspension: Suspension | null;
}>) {
  const t = translatorFor(language);
  const api = `/v1/organizers/${organizerId}/events`;
  const pages = `/${language}/organizers/${organizerId}/events`;
  const { state, reload, refresh } = useConsoleRead(api, readEvents);
  const { remove, dialog } = useDeleteDraft(language, api, refresh);
  useKeptFocus();
  const create = canCreate ? (
    <ButtonLink variant="primary" href={`${pages}/new`}>
      <Icon name="plus" />
      {t("events.new")}
    </ButtonLink>
  ) : undefined;
  // Without an event the button stands in the middle of the page, and the page has one of it.
  const some = state.kind === "ready" && state.value.length > 0;
  return (
    <Stack as="section" aria-labelledby="events-title">
      <PageHeader
        titleId="events-title"
        title={t("events.title")}
        primary={some ? create : undefined}
      />
      <Body
        language={language}
        organizerId={organizerId}
        pages={pages}
        canCreate={canCreate}
        remove={remove}
        state={state}
        suspension={suspension}
        reload={() => void reload()}
        create={create}
      />
      {dialog}
    </Stack>
  );
}
