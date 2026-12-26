"use client";

import { formatEventTime, formatNumber, type Language } from "@questify/shared";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { RoomChips } from "#src/components/run/RoomQuests.tsx";
import { actionLabel, type RoomActions } from "#src/components/run/use-room-actions.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { textFor } from "#src/lib/quests.ts";
import { takesAway, type RoomQuest } from "#src/lib/room.ts";
import { shareOf, voteCountsOf, type VoteCounts } from "#src/lib/votes.ts";
import { Button } from "#src/ui/Button.tsx";
import { BarRows } from "#src/ui/Charts.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

/** How often the votes of an open poll are read again while somebody looks at them. */
const EVERY_MS = 5000;

/** Every choice with its votes and its share of the voters, the most voted first. */
function Votes({ language, counts }: Readonly<{ language: Language; counts: VoteCounts }>) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  return (
    <DrawerPart
      title={t("quests.vote.voters", { count: number(counts.voters) })}
      info={counts.total > counts.voters ? infoTip(t, "quests.vote.sharesNote") : undefined}
    >
      <BarRows
        rows={counts.options
          .toSorted((one, other) => other.votes - one.votes)
          .map(({ id, text, votes }) => ({
            key: id,
            label: <bdi>{textFor(text, language)}</bdi>,
            value: `${number(votes)} (${number(shareOf(votes, counts.voters))}%)`,
            share: shareOf(votes, counts.voters) / 100,
          }))}
      />
    </DrawerPart>
  );
}

/** Until when the poll takes votes, with its whole date; nothing once it is closed. */
function Closes({
  language,
  one: { quest, poll },
}: Readonly<{ language: Language; one: RoomQuest }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  return poll !== "open" || quest.closesAt === null ? null : (
    <Muted>
      {t("quests.poll.open", { time: formatEventTime(new Date(quest.closesAt), zone, language) })}
    </Muted>
  );
}

/** A live poll that was sent, with its votes as they come in (FR-1025); closing it is right there. */
export function PollDrawer({
  language,
  api,
  one,
  actions,
  close,
}: Readonly<{
  language: Language;
  api: string;
  one: RoomQuest;
  actions: RoomActions;
  close: () => void;
}>) {
  const t = useTranslator(language);
  const { quest, poll, first } = one;
  const { state, reload } = useEventRead(
    `${api}/quests/${quest.id}/votes`,
    voteCountsOf,
    api,
    poll === "open" ? EVERY_MS : undefined,
  );
  return (
    <Drawer
      language={language}
      title={textFor(quest.title, language)}
      state={<RoomChips language={language} one={one} />}
      close={close}
      foot={
        first === null ? undefined : (
          <Button
            changes
            variant={takesAway(first) ? "danger" : "primary"}
            disabled={actions.busy}
            onClick={() => actions.act(first, quest)}
          >
            {t(actionLabel(first))}
          </Button>
        )
      }
    >
      <Closes language={language} one={one} />
      {state.kind === "loading" ? <Skeleton label={t("common.loading")} /> : null}
      {state.kind === "failed" ? <Failed language={language} retry={() => void reload()} /> : null}
      {state.kind === "ready" ? <Votes language={language} counts={state.value} /> : null}
    </Drawer>
  );
}
