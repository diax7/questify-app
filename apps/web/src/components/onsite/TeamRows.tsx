"use client";

import { formatNumber, type Language } from "@questify/shared";
import { InviteStatus } from "#src/components/onsite/InviteStatus.tsx";
import type { TeamActs } from "#src/components/onsite/use-team-acts.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { agoText } from "#src/lib/ago.ts";
import { shortTime } from "#src/lib/clock.ts";
import { actionKey, isQuiet, minutesQuiet } from "#src/lib/operator-activity.ts";
import {
  inviteName,
  isOpenCode,
  permissionsText,
  type InviteView,
  type TeamRow,
} from "#src/lib/operators.ts";
import { handleOf } from "#src/lib/players.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";

export type OperatorLine = Extract<TeamRow, { kind: "operator" }>;

/** The moment the numbers are from while the event is live, or null when nobody is at work. */
export type Now = string | null;

/** An operator who has done nothing for a while, although the event runs. */
export function IdleChip({
  language,
  line: { did },
  now,
}: Readonly<{ language: Language; line: OperatorLine; now: Now }>) {
  const t = useTranslator(language);
  return now !== null && did !== null && isQuiet(did, now) ? (
    <Badge tone="warning">{t("operatorActivity.quiet")}</Badge>
  ) : null;
}

/** What an operator did last and how long ago: "Scan · 5 minutes ago". */
export function useLastAct(language: Language) {
  const t = useTranslator(language);
  return ({ did }: OperatorLine, asOf: string): string => {
    const quiet = did === null ? null : minutesQuiet(did.lastAt, asOf);
    return quiet === null || did === null || did.lastAction === null
      ? t("operatorActivity.noActivity")
      : t("operatorActivity.lastLine", {
          action: t(actionKey(did.lastAction)),
          when: agoText(quiet, language),
        });
  };
}

/**
 * Somebody who works at the stations. While the event is live their line tells what they did last and how much today,
 * otherwise what they may do.
 */
export function OperatorRow({
  language,
  line,
  now,
  href,
  acts,
}: Readonly<{
  language: Language;
  line: OperatorLine;
  now: Now;
  href: string;
  acts: TeamActs;
}>) {
  const t = useTranslator(language);
  const lastAct = useLastAct(language);
  const { operator, through, did } = line;
  return (
    <ListRow
      language={language}
      picture={
        <Avatar
          name={operator.avatar}
          frame={operator.frame}
          username={operator.username}
          size={44}
        />
      }
      title={handleOf(operator.username, language)}
      href={href}
      state={<IdleChip language={language} line={line} now={now} />}
      facts={[
        through,
        ...(now === null
          ? [permissionsText(operator.abilities, t, language)]
          : [
              lastAct(line, now),
              t("devices.scans", { count: formatNumber(did?.scans ?? 0, language) }),
            ]),
      ]}
      menu={acts.operatorItems(operator)}
    />
  );
}

/** A code or an invite that nobody is an operator through: it waits for somebody, or is done with. */
export function InviteRow({
  language,
  invite,
  acts,
}: Readonly<{ language: Language; invite: InviteView; acts: TeamActs }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const name = inviteName(invite);
  const open = invite.status === "open";
  const show = t("liveOps.showCode");
  return (
    <ListRow
      language={language}
      icon={invite.kind === "email" ? "mail" : "scan"}
      title={name}
      state={<InviteStatus language={language} invite={invite} />}
      facts={[
        invite.kind === "email" ? t("operators.kind.email") : null,
        permissionsText(invite.abilities, t, language),
        open
          ? t("liveOps.until", {
              time: shortTime(new Date(invite.expiresAt), Date.now(), zone, language),
            })
          : null,
      ]}
      action={
        isOpenCode(invite) ? (
          <Button
            size="sm"
            aria-label={t("liveOps.rowAction", { action: show, name })}
            onClick={() => acts.show([invite.id])}
          >
            {show}
          </Button>
        ) : undefined
      }
      menu={acts.inviteItems(invite)}
    />
  );
}
