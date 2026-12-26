"use client";

import { formatEventTime, formatNumber, termFor, type Language } from "@questify/shared";
import type { RequestAnswers } from "#src/components/inbox/JoinRequests.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import { agoText, minutesSince } from "#src/lib/ago.ts";
import { isOutside, type EventPlayer } from "#src/lib/event-players.ts";
import type { Translate } from "#src/lib/language.ts";
import { handleOf } from "#src/lib/players.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** What the team can do about somebody of the event right now. */
export type PlayerActs = Readonly<{
  /** The address of the event's pages. */
  pages: string;
  /** Whether points can be given to them now. */
  gives: (player: EventPlayer) => boolean;
  give: (player: EventPlayer) => void;
  /** Lets them in, or turns them down, while they wait or were turned down. */
  answers: RequestAnswers;
  /** What only the owner decides; nothing for an editor. */
  standing: (player: EventPlayer) => MenuItems;
}>;

/** Where somebody stands when that is not simply playing, and what is open about them. */
export function PlayerChips({
  language,
  player: { status, openFlag, redeemPaused, rehearsal },
}: Readonly<{ language: Language; player: EventPlayer }>) {
  const t = useTranslator(language);
  return (
    <>
      {status === "active" ? null : (
        <Badge tone={status === "banned" ? "danger" : "neutral"}>
          {t(`players.status.${status}`)}
        </Badge>
      )}
      {openFlag === null ? null : <Badge tone="warning">{t("studio.menu.flagged")}</Badge>}
      {redeemPaused ? <Badge tone="warning">{t("players.redeemPaused")}</Badge> : null}
      {rehearsal ? <Badge>{t("rehearsal.badge")}</Badge> : null}
    </>
  );
}

/** Their points under the event's own word for them, and when they joined; nobody has either before they are let in. */
export function usePlayerFacts(language: Language, player: EventPlayer) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const currency = termFor(useEventTerms().currency, language);
  const { joinedAt, score } = player;
  const inside = !isOutside(player);
  const joined = (time: string) => t(inside ? "liveOps.joinedAt" : "liveOps.askedAt", { time });
  return {
    currency: t("players.points", { currency }),
    points: inside ? formatNumber(score, language) : null,
    /** "Joined 5 min ago", for a list that is looked through. */
    ago: joinedAt === null ? null : joined(agoText(minutesSince(joinedAt, Date.now()), language)),
    /** The moment itself, for the one who is looked at. */
    at: joinedAt === null ? null : joined(formatEventTime(new Date(joinedAt), zone, language)),
  };
}

/** The lines of their menu that are the same in the list and in their drawer. */
export const playerItems = (player: EventPlayer, acts: PlayerActs, t: Translate): MenuItems => [
  player.openFlag !== null && {
    label: t("liveOps.openCase"),
    icon: "flag",
    href: `${acts.pages}/flags?edit=${player.openFlag}`,
  },
  player.status === "pending" && {
    label: t("requests.decline"),
    icon: "close",
    select: () => void acts.answers.answer(player, false),
  },
  ...acts.standing(player),
];

/** Lets somebody in: small in their row, the drawer's one button when they are looked at. */
export function LetIn({
  language,
  player,
  answers,
  row = false,
}: Readonly<{
  language: Language;
  player: EventPlayer;
  answers: RequestAnswers;
  row?: boolean;
}>) {
  const t = useTranslator(language);
  const action = t("requests.accept");
  const name = handleOf(player.username, language);
  return (
    <Button
      changes
      {...(row
        ? { size: "sm", "aria-label": t("liveOps.rowAction", { action, name }) }
        : { variant: "primary" })}
      disabled={answers.busy}
      aria-busy={answers.about === player.id}
      onClick={() => void answers.answer(player, true)}
    >
      {action}
    </Button>
  );
}

/** One person of the event: who they are, their points, and in the menu what the team can do. The row opens their drawer. */
export function PlayerRow({
  language,
  player,
  href,
  acts,
}: Readonly<{ language: Language; player: EventPlayer; href: string; acts: PlayerActs }>) {
  const t = useTranslator(language);
  const { currency, points, ago } = usePlayerFacts(language, player);
  return (
    <ListRow
      language={language}
      picture={
        <Avatar
          name={player.avatar}
          frame={player.frame}
          username={player.username ?? ""}
          size={44}
        />
      }
      title={handleOf(player.username, language)}
      href={href}
      state={<PlayerChips language={language} player={player} />}
      facts={[ago]}
      figure={
        points === null ? null : (
          <>
            <ScreenReaderOnly>{currency}: </ScreenReaderOnly>
            <strong>{points}</strong>
          </>
        )
      }
      action={
        isOutside(player) ? (
          <LetIn language={language} player={player} answers={acts.answers} row />
        ) : undefined
      }
      menu={[
        acts.gives(player) && {
          label: t("studio.menu.give"),
          icon: "award",
          select: () => acts.give(player),
        },
        ...playerItems(player, acts, t),
      ]}
    />
  );
}
