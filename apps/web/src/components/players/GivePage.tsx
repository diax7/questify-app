"use client";

import { formatNumber, type Language } from "@questify/shared";
import { personHref } from "#src/components/inbox/person.ts";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { EventList } from "#src/components/organizer/EventList.tsx";
import { eventApi, eventPages, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { GiveDrawer } from "#src/components/players/GiveDrawer.tsx";
import { LimitsDrawer } from "#src/components/players/LimitsDrawer.tsx";
import styles from "#src/components/players/players.module.css";
import { useCanGive } from "#src/components/players/use-can-give.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { kindKey, readReport, reportAmount, whoOf, type ReportLine } from "#src/lib/awards.ts";
import { dateAndTime } from "#src/lib/clock.ts";
import { isolate, type Translate } from "#src/lib/language.ts";
import { handleOf } from "#src/lib/players.ts";
import { textFor } from "#src/lib/quests.ts";
import { staffShown } from "#src/lib/support-label.ts";
import { useKeptFocus } from "#src/lib/use-kept-focus.ts";
import { usePages } from "#src/lib/use-pages.ts";
import { useNarrow } from "#src/lib/use-wide.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** What the address names in place of a line of the list: the owner's limits. */
const LIMITS = "limits";

/** The page's name, the way to give points while they can be given, and the owner's limits in its menu. */
function Head({
  language,
  give,
  limits,
}: Readonly<{
  language: Language;
  give: (() => void) | undefined;
  /** Left out for an editor: only the owner sets them. */
  limits: (() => void) | undefined;
}>) {
  const t = useTranslator(language);
  const title = t("liveOps.given");
  return (
    <PageHeader
      title={title}
      primary={
        give === undefined ? undefined : (
          <Button variant="primary" onClick={give}>
            <Icon name="award" />
            {t("studio.menu.give")}
          </Button>
        )
      }
      menu={
        limits === undefined ? undefined : (
          <RowMenu
            language={language}
            title={title}
            items={[{ label: t("awards.caps"), icon: "sliders", select: limits }]}
          />
        )
      }
    />
  );
}

/** What the line is about, when that is not simply points: the quest that was given, or what happened instead. */
function aboutOf({ quest, kind }: ReportLine, language: Language, t: Translate): string | null {
  if (quest !== null) {
    return textFor(quest.title, language);
  }
  return kind === "award" ? null : t(kindKey(kind));
}

type Gift = Readonly<{ language: Language; line: ReportLine }>;

/** When it was given, by the event's own clock. */
function GiftMoment({ language, line }: Gift) {
  const zone = useEventZone();
  return <time dateTime={line.at}>{dateAndTime(new Date(line.at), zone, language)}</time>;
}

/** How many points, and before them when: each has its own column down the list. A phone has room for the points alone. */
function GiftFigure({ language, line, narrow }: Gift & Readonly<{ narrow: boolean }>) {
  const { sign, size } = reportAmount(line);
  const points = (
    <strong dir="ltr">
      {sign}
      {formatNumber(size, language)}
    </strong>
  );
  return narrow ? (
    points
  ) : (
    <span className={styles.gift}>
      <GiftMoment language={language} line={line} />
      {points}
    </span>
  );
}

/** One gift, or one taken back: to whom, how much, what for, why, by whom and when. It opens the person. */
function GiftRow({ language, pages, line }: Gift & Readonly<{ pages: string }>) {
  const t = useTranslator(language);
  const narrow = useNarrow();
  const { enrollmentId, username } = line.player;
  const who = staffShown(whoOf(line.by), language);
  return (
    <ListRow
      language={language}
      icon={line.kind === "removal" ? "undo" : "award"}
      title={handleOf(username, language)}
      href={username === null ? undefined : personHref(pages, enrollmentId)}
      state={
        <>
          {line.bulkId === null ? null : <Badge>{t("awards.bulkTag")}</Badge>}
          {line.removed ? <Badge>{t("awards.removedTag")}</Badge> : null}
        </>
      }
      facts={[
        aboutOf(line, language, t),
        who === null ? null : t("awards.by", { name: isolate(who) }),
        narrow ? <GiftMoment key="at" language={language} line={line} /> : null,
      ]}
      figure={<GiftFigure language={language} line={line} narrow={narrow} />}
      quote={line.reason ?? undefined}
    />
  );
}

/** Nothing was given by hand yet. */
function NoGifts({
  language,
  give,
}: Readonly<{ language: Language; give: (() => void) | undefined }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="op-award"
      title={t("studio.empty.awards")}
      action={
        give === undefined ? undefined : (
          <Button onClick={give}>{t("studio.empty.awards.action")}</Button>
        )
      }
    />
  );
}

/** What this page can be asked for now: points while somebody can get them, and by the owner the limits. */
function useAsked(api: string) {
  const info = useEventInfo();
  const { editing, adding, add, edit, close } = useDrawerAddress();
  const give = useCanGive(api) ? add : undefined;
  const limits = info?.owner === true ? () => edit(LIMITS) : undefined;
  return {
    give,
    limits,
    gives: adding && give !== undefined,
    sets: editing === LIMITS && limits !== undefined,
    close,
  };
}

/**
 * Points given by hand (FR-311, FR-1712, OD-52): the way to give them, to one person or to many, and every gift and every
 * removal with who, why and when. How much the team may give is the owner's, behind the page's menu.
 */
export function GivePage(place: Place) {
  const { language } = place;
  const api = eventApi(place);
  const pages = eventPages(place);
  const { give, limits, gives, sets, close } = useAsked(api);
  const list = usePages({ path: `${api}/awards`, read: readReport, under: api });
  const rows = list.pages.kind === "ready" ? list.pages.rows : [];
  const answered = useAnswered(gives || sets, close);
  const form = { language, api, close, done: (says: string) => answered({ says }) };
  useKeptFocus();
  return (
    <Stack>
      <Head language={language} give={give} limits={limits} />
      <EventList
        language={language}
        list={list}
        empty={<NoGifts language={language} give={give} />}
      >
        <List>
          {rows.map((line) => (
            <GiftRow key={line.id} language={language} pages={pages} line={line} />
          ))}
        </List>
      </EventList>
      {gives ? <GiveDrawer {...form} /> : null}
      {sets ? (
        <LimitsDrawer
          {...form}
          caps={list.extra}
          needs={{ state: list.pages, reload: list.reload }}
        />
      ) : null}
    </Stack>
  );
}
