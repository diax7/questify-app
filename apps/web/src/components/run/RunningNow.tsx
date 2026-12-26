"use client";

import { formatEventTime, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import styles from "#src/components/run/run.module.css";
import { useStopBoost } from "#src/components/run/use-boosts.ts";
import { actionLabel, type RoomActions } from "#src/components/run/use-room-actions.tsx";
import { useStopCheers } from "#src/components/run/use-stop-cheers.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { questArt } from "#src/lib/art-meaning.ts";
import type { WebArtName } from "#src/lib/art-names.ts";
import { dayTime } from "#src/lib/clock.ts";
import { textFor } from "#src/lib/quests.ts";
import type { RoomQuest } from "#src/lib/room.ts";
import type { Running } from "#src/lib/running.ts";
import { spanText } from "#src/lib/spans.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import type { IconName } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

type Shown = Readonly<{
  title: string;
  art?: WebArtName;
  icon?: IconName;
  href?: string;
  state?: ReactNode;
  /** What it is, when its name does not say that. */
  what?: string;
  /** Its one button; left out for somebody who may not end it. */
  end?: Readonly<{ label: string; busy: boolean; press: () => void }> | undefined;
}>;

/** How long it still runs; a number and its unit stay on one line. */
const span = (ms: number, language: Language) =>
  spanText(ms, language).replaceAll(/(?<=\d) /gu, "\u00A0");

/** One thing that runs: what it is, until when, how long that still is, and the button that ends it. */
function RunningRow({
  language,
  endsAt,
  now,
  shown: { what, end, title, ...row },
}: Readonly<{ language: Language; endsAt: string; now: number; shown: Shown }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const until = new Date(endsAt);
  return (
    <ListRow
      {...row}
      language={language}
      title={title}
      facts={[
        what,
        <time key="until" dateTime={endsAt} title={formatEventTime(until, zone, language)}>
          {t("liveOps.until", { time: dayTime(until, now, zone, language) })}
        </time>,
      ]}
      figure={
        <span className={styles.remaining}>
          {t("liveOps.timeLeft", { time: span(until.getTime() - now, language) })}
        </span>
      }
      action={
        end === undefined ? undefined : (
          <Button
            changes
            size="sm"
            variant="danger"
            disabled={end.busy}
            aria-label={t("liveOps.rowAction", { action: end.label, name: title })}
            onClick={end.press}
          >
            {end.label}
          </Button>
        )
      }
    />
  );
}

/**
 * Everything that runs in the event right now, what ends next first (FR-1025, FR-1841): double points, flash quests, open
 * polls and a cheers moment, each with its end and the button that ends it now. While nothing runs there is no such part.
 */
export function RunningNow({
  language,
  api,
  now,
  running,
  actions,
  votes,
  owner,
}: Readonly<{
  language: Language;
  api: string;
  now: number;
  running: readonly Running[];
  actions: RoomActions;
  /** The address of a poll's votes. */
  votes: (quest: RoomQuest) => string;
  owner: boolean;
}>) {
  const t = useTranslator(language);
  const boosts = useStopBoost(language, api);
  const cheers = useStopCheers(language, api);
  const stop = t("boosts.page.stop");
  const shownOf = (one: Running): Shown => {
    switch (one.kind) {
      case "boost":
        return {
          icon: "bolt",
          title: textFor(one.boost.category, language),
          what: t("boosts.page.title"),
          end: { label: stop, busy: boosts.busy, press: () => boosts.stop(one.boost) },
        };
      case "quest": {
        const { quest } = one.one;
        const polls = one.action === "close";
        return {
          art: questArt(quest.type),
          title: textFor(quest.title, language),
          what: t(polls ? "liveOps.livePoll" : "quests.flash.badge"),
          ...(polls ? { href: votes(one.one) } : {}),
          state:
            quest.paused === true ? (
              <Badge tone="warning">{t("control.quests.paused")}</Badge>
            ) : undefined,
          end: {
            label: t(actionLabel(one.action)),
            busy: actions.busy,
            press: () => actions.act(one.action, quest),
          },
        };
      }
      case "cheers":
        return {
          icon: "heart",
          title: t("cheers.title"),
          end: owner ? { label: stop, busy: cheers.busy, press: cheers.stop } : undefined,
        };
    }
  };
  return (
    <>
      {running.length === 0 ? null : (
        <PagePart title={t("liveOps.runningNow")}>
          <List label={t("liveOps.runningNow")}>
            {running.map((one) => (
              <RunningRow
                key={one.key}
                language={language}
                endsAt={one.endsAt}
                now={now}
                shown={shownOf(one)}
              />
            ))}
          </List>
        </PagePart>
      )}
      {boosts.dialog}
      {cheers.dialog}
    </>
  );
}
