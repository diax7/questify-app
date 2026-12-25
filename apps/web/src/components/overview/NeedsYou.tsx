"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useRequestAnswers } from "#src/components/inbox/JoinRequests.tsx";
import { afterGone, useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { eventApi, eventPages, useWaits } from "#src/components/organizer/EventScope.tsx";
import { NotLoaded } from "#src/components/overview/NotLoaded.tsx";
import styles from "#src/components/overview/overview.module.css";
import { QueueDrawer, QueueRow, type QueueOf } from "#src/components/overview/QueueRow.tsx";
import type { Queue, QueueReads } from "#src/components/overview/use-queue.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { inboxNumber } from "#src/lib/overview.ts";
import { lineId, type QueueLine } from "#src/lib/queue.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List } from "#src/ui/ListRow.tsx";
import { SubHeading } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { TextLink } from "#src/ui/Text.tsx";

/** Nothing waits. The picture is for the event's own page; a card on Home says it in a line. */
function AllClear({ language, small }: Readonly<{ language: Language; small: boolean }>) {
  const says = useTranslator(language)("studio.state.clear");
  return small ? (
    <p className={styles.clear}>
      <Icon name="check" />
      {says}
    </p>
  ) : (
    <StateView art="guide-coffee" title={says} />
  );
}

/** The rows, and over them the one that is open. An answer takes its row away and hands the focus to the next one. */
function QueueList({
  info,
  lines,
  drop,
  small,
}: Readonly<{
  info: QueueOf;
  lines: readonly QueueLine[];
  drop: (id: string) => void;
  small: boolean;
}>) {
  const { language } = info;
  const drawer = useDrawerAddress();
  const opened = useOpened(lines, drawer.editing);
  const answered = useAnswered(drawer.editing !== null, drawer.close);
  useDropDeadLink(drawer.editing !== null && opened === null, drawer.close);
  const done = (id: string, says: string) => {
    answered({
      says,
      next: afterGone(
        lines.map((line) => line.id),
        id,
      ),
    });
    drop(id);
  };
  const answers = useRequestAnswers(language, eventApi(info), (id, says) =>
    done(lineId("join", id), says),
  );
  return (
    <>
      {lines.length === 0 ? (
        <AllClear language={language} small={small} />
      ) : (
        <List short flat={small}>
          {lines.map((line) => (
            <QueueRow
              key={line.id}
              info={info}
              line={line}
              href={drawer.editHref(line.id)}
              open={() => drawer.edit(line.id)}
              answers={answers}
            />
          ))}
        </List>
      )}
      {opened === null ? null : (
        <QueueDrawer
          key={opened.id}
          info={info}
          line={opened}
          close={drawer.close}
          done={(says) => done(opened.id, says)}
        />
      )}
    </>
  );
}

/** The Inbox's number: on the event's page the one its menu shows, on Home, without that menu, the one that came with the rows. */
function useInboxNumber(queue: Queue, onHome: boolean): number {
  const inMenu = inboxNumber(useWaits());
  const read = queue.kind === "ready" ? queue.count : 0;
  return onHome ? read : inMenu;
}

/** The way to the whole Inbox, with its number. */
function QueueHead({
  info,
  queue,
  small,
}: Readonly<{ info: QueueOf; queue: Queue; small: boolean }>) {
  const { language } = info;
  const t = useTranslator(language);
  const count = useInboxNumber(queue, small);
  return (
    <div className={styles.groupHead}>
      <SubHeading as={small ? "h3" : "h2"} id="needs-title">
        {t("studio.needsYou")}
      </SubHeading>
      <TextLink href={`${eventPages(info)}/inbox`}>
        {t("inbox.title")}
        {count === 0 ? null : <strong> {formatNumber(count, language)}</strong>}
      </TextLink>
    </div>
  );
}

/** Nobody knows what waits. The picture of a failure is for the event's own page; Home has other things to say. */
function Unread({
  language,
  retry,
  small,
}: Readonly<{ language: Language; retry: () => void; small: boolean }>) {
  return small ? (
    <NotLoaded language={language} retry={retry} />
  ) : (
    <Failed language={language} retry={retry} />
  );
}

/** The rows while they are on their way: on Home the two there will be, so nothing moves when they come. */
function Waiting({ language, small }: Readonly<{ language: Language; small: boolean }>) {
  const t = useTranslator(language);
  return small ? (
    <span className={styles.boneRows} aria-hidden="true" />
  ) : (
    <Skeleton label={t("common.loading")} />
  );
}

/**
 * What waits for the team, the most urgent first (FR-1825). Each row opens its thing over this page and is answered
 * there; the rest is in the Inbox. `small` is for the event's card on Home.
 */
export function NeedsYou({
  info,
  reads: { queue, again, drop },
  small = false,
}: Readonly<{ info: QueueOf; reads: QueueReads; small?: boolean }>) {
  const { language } = info;
  return (
    <section className={styles.group} aria-labelledby="needs-title">
      <QueueHead info={info} queue={queue} small={small} />
      {queue.kind === "loading" ? <Waiting language={language} small={small} /> : null}
      {queue.kind === "failed" ? <Unread language={language} retry={again} small={small} /> : null}
      {queue.kind === "ready" ? (
        <QueueList info={info} lines={queue.lines} drop={drop} small={small} />
      ) : null}
    </section>
  );
}
