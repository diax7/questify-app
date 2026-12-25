"use client";

import type { Language } from "@questify/shared";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Ago } from "#src/components/inbox/Ago.tsx";
import { AllClear } from "#src/components/inbox/AllClear.tsx";
import { FlagDrawer } from "#src/components/inbox/FlagDrawer.tsx";
import { HoldRow } from "#src/components/inbox/HoldRow.tsx";
import { actionId, useAnswered, useNext } from "#src/components/inbox/use-answered.ts";
import { EventList } from "#src/components/organizer/EventList.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { caseReasons, readFlags, resolutionKey, type FlagLine } from "#src/lib/flags.ts";
import { handleOf } from "#src/lib/players.ts";
import { usePages } from "#src/lib/use-pages.ts";
import { addressWith, useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";

/** One case in a list; its name and its button open the same drawer. */
export function FlagRow({
  language,
  line,
  rowKey,
  href,
  open,
}: Readonly<{
  language: Language;
  line: FlagLine;
  /** The case's key in the list it stands in, for the focus after it is closed. */
  rowKey: string;
  href: string;
  open: () => void;
}>) {
  const t = useTranslator(language);
  const name = handleOf(line.player.username, language);
  return (
    <ListRow
      language={language}
      icon="flag"
      title={name}
      href={href}
      state={
        line.status === "open" ? undefined : <Badge>{t(resolutionKey(line.resolution))}</Badge>
      }
      figure={line.raisedAt === null ? null : <Ago iso={line.raisedAt} language={language} />}
      quote={caseReasons(line, language, t).join(" · ")}
      action={
        line.status === "open" ? (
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

/** The address a case had before it opened in a drawer (`?case=12`) becomes the drawer's. */
function useOldCaseLink(): void {
  const pathname = usePathname();
  const params = useSearchParams();
  const id = params.get("case");
  useEffect(() => {
    if (id !== null) {
      window.history.replaceState(
        null,
        "",
        addressWith(pathname, new URLSearchParams(window.location.search), {
          case: null,
          edit: id,
        }),
      );
    }
  }, [id, pathname]);
}

/**
 * The event's flagged activity (FR-335, FR-336, T-209): the desk's hold on prizes, and under it the open cases newest
 * first or the closed ones. A row opens its case beside the list; once it is closed the next one takes the focus.
 */
export function FlagsPage({
  language,
  organizerId,
  eventId,
  owner,
}: Readonly<{ language: Language; organizerId: string; eventId: string; owner: boolean }>) {
  const t = useTranslator(language);
  const api = `/v1/organizers/${organizerId}/events/${eventId}`;
  const filter = useListFilter();
  const closed = filter.show === "closed";
  const list = usePages({
    path: `${api}/flags?status=${closed ? "closed" : "open"}`,
    read: readFlags,
    under: api,
  });
  useOldCaseLink();
  const drawer = useDrawerAddress();
  const answered = useAnswered(drawer.editing !== null, drawer.close);
  const rows = list.pages.kind === "ready" ? list.pages.rows : [];
  const next = useNext(
    rows.map((row) => row.id),
    drawer.editing,
  );
  const done = (id: string, says: string) => {
    answered({ says, next: next(id) });
    list.drop([id]);
  };
  return (
    <Stack as="section" aria-labelledby="flags-title">
      <PageHeader titleId="flags-title" title={t("flags.title")} info={infoTip(t, "flags.intro")} />
      <HoldRow language={language} api={api} owner={owner} />
      <ListToolbar
        language={language}
        list={filter}
        total={0}
        filters={[
          { key: "all", label: t("flags.open") },
          { key: "closed", label: t("flags.closed") },
        ]}
      />
      <EventList
        language={language}
        list={list}
        empty={
          closed ? <NoMatch language={language} list={filter} /> : <AllClear language={language} />
        }
      >
        <List label={t(closed ? "flags.closed" : "flags.open")}>
          {rows.map((line) => (
            <FlagRow
              key={line.id}
              language={language}
              line={line}
              rowKey={line.id}
              href={drawer.editHref(line.id)}
              open={() => drawer.edit(line.id)}
            />
          ))}
        </List>
      </EventList>
      {drawer.editing === null ? null : (
        <FlagDrawer
          key={drawer.editing}
          language={language}
          api={api}
          pages={`/${language}/organizers/${organizerId}/events/${eventId}`}
          id={drawer.editing}
          line={rows.find(({ id }) => id === drawer.editing) ?? null}
          owner={owner}
          close={drawer.close}
          done={(says) => done(drawer.editing ?? "", says)}
        />
      )}
    </Stack>
  );
}
