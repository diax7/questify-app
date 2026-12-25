"use client";

import { formatNumber, termFor, type Language } from "@questify/shared";
import type { HTMLAttributes, ReactNode } from "react";
import { useHold } from "#src/components/HeldNotice.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import styles from "#src/components/quests/quests.module.css";
import { isScanned, ScanLink } from "#src/components/quests/ScanLink.tsx";
import { useQuestScore } from "#src/components/QuestScoreBadge.tsx";
import { RoomChips } from "#src/components/run/RoomQuests.tsx";
import { SponsorBadge } from "#src/components/SponsorBadge.tsx";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import { CURRENCY_ART, questArt } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import { dayTime, shortTime } from "#src/lib/clock.ts";
import { KIND_NAMES } from "#src/lib/quest-families.ts";
import { SIGNS, standingOf, type Lack, type TrailQuest } from "#src/lib/quest-trail.ts";
import { textFor, type QuestView } from "#src/lib/quests.ts";
import { useNarrow } from "#src/lib/use-wide.ts";
import { Badge, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** What takes a row in the hand; it stands at the row's start while the order can be changed. */
export type Grip = HTMLAttributes<HTMLElement> | undefined;

/** The quest's picture as a stop on the trail, with a sign when something about it is out of the ordinary. */
function Stop({
  one,
  title,
  grip,
  language,
}: Readonly<{ language: Language; one: TrailQuest; title: string; grip: Grip }>) {
  const t = useTranslator(language);
  const standing = standingOf(one);
  const sign = SIGNS[standing];
  return (
    <>
      <span className={styles.stop} data-standing={standing} data-quest={one.quest.id}>
        <img
          src={WEB_ART[questArt(one.quest.type)]}
          alt=""
          width={36}
          height={36}
          loading="lazy"
          draggable={false}
        />
        {sign === undefined ? null : (
          <span className={styles.sign}>
            <Icon name={sign} />
          </span>
        )}
      </span>
      {grip === undefined ? null : (
        <span
          aria-hidden="true"
          className={styles.grip}
          title={t("layout.drag", { item: title })}
          {...grip}
        >
          <Icon name="grip" />
        </span>
      )}
    </>
  );
}

const LACKS = {
  off: "editors.lacks.off",
  description: "editors.lacks.description",
  arabic: "editors.lacks.arabic",
  english: "editors.lacks.english",
} as const satisfies Record<Lack, string>;

/** How many of the first players can still have the extra points. */
function FirstBonus({ language, quest }: Readonly<{ language: Language; quest: QuestView }>) {
  const t = useTranslator(language);
  const bonus = quest.firstBonus ?? null;
  return bonus === null ? null : (
    <Badge>
      {t("builder.firstBonus.listLeft", {
        slots: formatNumber(bonus.slots, language),
        left: formatNumber(bonus.left, language),
      })}
    </Badge>
  );
}

/** What is unusual about it: hidden by Questify, its clock, what the team did with it, and what it still lacks. */
function Chips({
  language,
  one,
  held,
}: Readonly<{ language: Language; one: TrailQuest; held: boolean }>) {
  const t = useTranslator(language);
  const { quest, lacks } = one;
  return (
    <>
      {held ? <Badge tone="danger">{t("liveOps.unpublished")}</Badge> : null}
      <RoomChips language={language} one={one} />
      {lacks.map((lack) => (
        <Badge key={lack} tone="warning">
          {t(LACKS[lack])}
        </Badge>
      ))}
      <FirstBonus language={language} quest={quest} />
      <SponsorBadge language={language} kind="quest" targetId={quest.id} />
    </>
  );
}

/** What it pays, in the event's own coin. In a column of its own the coins stand under each other. */
function Points({
  language,
  points,
  column,
}: Readonly<{ language: Language; points: number; column: boolean }>) {
  const t = useTranslator(language);
  const { currency } = useEventTerms();
  const number = formatNumber(points, language);
  return (
    <span className={styles.points} data-column={column ? "" : undefined}>
      <img src={WEB_ART[CURRENCY_ART[currency.icon]]} alt="" width={20} height={20} />
      <span aria-hidden="true">{number}</span>
      <ScreenReaderOnly>
        {t("quests.pointsShort", { points: number, currency: termFor(currency, language) })}
      </ScreenReaderOnly>
    </span>
  );
}

/** When players can do it, by its own hours: what comes next of them, or since when it is over. */
function useHours(
  language: Language,
  { quest: { opensAt, closesAt }, hours, flash, poll }: TrailQuest,
): readonly ReactNode[] {
  const t = useTranslator(language);
  const zone = useEventZone();
  const time = (told: typeof dayTime, at: string) => told(new Date(at), Date.now(), zone, language);
  // A flash quest and a live poll have their clock in their chip.
  if (flash !== null || poll !== null) {
    return [];
  }
  return [
    hours === "before" && opensAt !== null
      ? t("quests.opens", { time: time(dayTime, opensAt) })
      : null,
    closesAt === null
      ? null
      : hours === "after"
        ? t("editors.quest.closed", { time: time(dayTime, closesAt) })
        : t("quests.closes", { time: time(shortTime, closesAt) }),
  ];
}

/** How many of those who rated it liked it; a phone has room for a heart and the share of them. */
function useLiked(language: Language, questId: string, narrow: boolean): ReactNode {
  const t = useTranslator(language);
  const score = useQuestScore(questId);
  if (score === null) {
    return null;
  }
  const percent = formatNumber(score.percent, language);
  const said = t("editors.quest.liked", {
    percent,
    count: formatNumber(score.up + score.down, language),
  });
  return narrow ? (
    <span className={styles.liked}>
      <Icon name="heart" />
      <span aria-hidden="true">{`${percent}%`}</span>
      <ScreenReaderOnly>{said}</ScreenReaderOnly>
    </span>
  ) : (
    said
  );
}

/** Its kind, where its code is, its place, what players thought of it, and when they can do it. */
function useFacts(
  language: Language,
  one: TrailQuest,
  { narrow, codeHref }: Readonly<{ narrow: boolean; codeHref: string }>,
): readonly ReactNode[] {
  const t = useTranslator(language);
  const { id, type, placeName } = one.quest;
  const liked = useLiked(language, id, narrow);
  const hours = useHours(language, one);
  return [
    type === "scan_qr" ? null : t(KIND_NAMES[type]),
    isScanned(one.quest) && <ScanLink language={language} quest={one.quest} href={codeHref} />,
    placeName === null || placeName === undefined ? null : textFor(placeName, language),
    liked,
    ...hours,
  ];
}

/** Whether the counts of a quest say something about it once the event is over. */
export const hasResults = ({ quest: { type } }: TrailQuest): boolean =>
  type === "vote" || type === "survey";

/** One quest on the trail: its picture as a stop, how it stands, what it pays, its next step, and the rest in its menu. */
export function QuestRow({
  language,
  one,
  href,
  codeHref,
  grip,
  action,
  menu,
  current,
}: Readonly<{
  language: Language;
  one: TrailQuest;
  /** Opens its form; left out once nothing about it can change. */
  href: string | undefined;
  /** Its place on the page of codes. */
  codeHref: string;
  grip: Grip;
  action: ReactNode;
  menu: MenuItems;
  /** Its drawer is open. */
  current: boolean;
}>) {
  const title = textFor(one.quest.title, language);
  // Beside a stop of the trail a phone has room for the name alone: there the points begin the line under it.
  const narrow = useNarrow();
  const facts = useFacts(language, one, { narrow, codeHref });
  const hold = useHold("quest", one.quest.id);
  const points = <Points language={language} points={one.quest.points} column={!narrow} />;
  return (
    <ListRow
      language={language}
      title={title}
      href={href}
      current={current}
      picture={<Stop language={language} one={one} title={title} grip={grip} />}
      state={<Chips language={language} one={one} held={hold !== undefined} />}
      facts={narrow ? [points, ...facts] : facts}
      figure={narrow ? undefined : points}
      quote={hold?.note}
      action={action}
      menu={menu}
    />
  );
}
