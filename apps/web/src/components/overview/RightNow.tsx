"use client";

import type { Language } from "@questify/shared";
import { Ago } from "#src/components/inbox/Ago.tsx";
import { eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import styles from "#src/components/overview/overview.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { ControlView, FeedItem } from "#src/lib/control-room.ts";
import { handleOf } from "#src/lib/players.ts";
import { textFor } from "#src/lib/quests.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { ButtonLink } from "#src/ui/Button.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { SubHeading } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { TextLink } from "#src/ui/Text.tsx";

/** As many as the queue beside it has, so the two end together. */
const ROWS = 6;

/** Nobody is here yet: the way to change that is the event's link. */
export function NobodyYet({ info }: Readonly<{ info: EventInfo }>) {
  const t = useTranslator(info.language);
  return (
    <StateView
      art="guide-wave"
      title={t("studio.empty.players")}
      action={<ButtonLink href={`${eventPages(info)}/joining`}>{t("studio.row.share")}</ButtonLink>}
    />
  );
}

/** Who finished which quest, and when. */
function Finished({ language, item }: Readonly<{ language: Language; item: FeedItem }>) {
  return (
    <ListRow
      language={language}
      title={handleOf(item.username, language)}
      picture={<Avatar name={item.avatar} frame={item.frame} username={item.username} size={44} />}
      facts={[textFor(item.title, language), <Ago key="ago" iso={item.at} language={language} />]}
    />
  );
}

/** What was finished last, a row each; until somebody has finished something, a line that says so. */
function Feed({ language, feed }: Readonly<{ language: Language; feed: ControlView["feed"] }>) {
  const t = useTranslator(language);
  return feed.length === 0 ? (
    <StateView title={t("control.feed.empty")} />
  ) : (
    <List>
      {feed.slice(0, ROWS).map((item) => (
        <Finished key={item.id} language={language} item={item} />
      ))}
    </List>
  );
}

/** The last quests finished, the newest first; the whole feed is in the control room. `null` while it is on its way. */
export function RightNow({ info, view }: Readonly<{ info: EventInfo; view: ControlView | null }>) {
  const { language } = info;
  const t = useTranslator(language);
  const feed = view?.feed ?? null;
  return (
    <section className={styles.group} aria-labelledby="now-title">
      <div className={styles.groupHead}>
        <SubHeading as="h2" id="now-title">
          {t("studio.rightNow")}
        </SubHeading>
        {feed !== null && feed.length > ROWS ? (
          <TextLink href={`${eventPages(info)}/control`}>{t("studio.list.all")}</TextLink>
        ) : null}
      </div>
      {feed === null ? (
        <Skeleton label={t("common.loading")} />
      ) : (
        <Feed language={language} feed={feed} />
      )}
    </section>
  );
}
