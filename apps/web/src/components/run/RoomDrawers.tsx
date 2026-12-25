"use client";

import type { Language } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { GiveDrawer } from "#src/components/players/GiveDrawer.tsx";
import { AnnounceDrawer } from "#src/components/run/AnnounceDrawer.tsx";
import { BoostRow } from "#src/components/run/BoostRow.tsx";
import { DoubleDrawer } from "#src/components/run/DoubleDrawer.tsx";
import { PollDrawer } from "#src/components/run/PollDrawer.tsx";
import { useBoosts, useStopBoost } from "#src/components/run/use-boosts.ts";
import type { RoomActions } from "#src/components/run/use-room-actions.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { boostsInOrder, boostStateOf } from "#src/lib/boosts.ts";
import type { RoomQuest } from "#src/lib/room.ts";
import type { useDrawerAddress } from "#src/ui/address.tsx";
import { List } from "#src/ui/ListRow.tsx";

/** What a live poll's votes are called in the page's address. */
export const votesOf = ({ quest }: RoomQuest): string => `poll-${quest.id}`;

type Shared = Readonly<{
  language: Language;
  api: string;
  close: () => void;
  done: (says: string) => void;
}>;

/** A new stretch of double points, under the ones that run now or are still to come. */
function Doubles({ pages, now, ...shared }: Shared & Readonly<{ pages: string; now: number }>) {
  const { language, api } = shared;
  const t = useTranslator(language);
  const boosts = useBoosts(api);
  const { busy, stop, dialog } = useStopBoost(language, api);
  const rows =
    boosts.state.kind === "ready"
      ? boostsInOrder(boosts.state.value, now).filter(
          (boost) => boostStateOf(boost, now) !== "ended",
        )
      : [];
  return (
    <>
      <DoubleDrawer
        {...shared}
        boost={null}
        needs={boosts}
        before={
          rows.length === 0 ? null : (
            <List label={t("boosts.page.title")}>
              {rows.map((boost) => (
                <BoostRow
                  key={boost.id}
                  language={language}
                  boost={boost}
                  now={now}
                  busy={busy}
                  stop={stop}
                  href={boost.editable ? `${pages}/boosts?edit=${boost.id}` : undefined}
                />
              ))}
            </List>
          )
        }
      />
      {dialog}
    </>
  );
}

/** What the room opens over itself: an announcement, double points, points for somebody, or the votes of a poll. */
export function RoomDrawers({
  language,
  api,
  pages,
  address,
  open,
  quests,
  actions,
  now,
}: Readonly<{
  language: Language;
  api: string;
  pages: string;
  address: ReturnType<typeof useDrawerAddress>;
  /** The event is live: once it is over, only votes can still be looked at. */
  open: boolean;
  quests: readonly RoomQuest[];
  actions: RoomActions;
  now: number;
}>) {
  const { editing, close } = address;
  const answered = useAnswered(editing !== null, close);
  const shared: Shared = { language, api, close, done: (says) => answered({ says }) };
  const poll = quests.find((one) => votesOf(one) === editing);
  if (poll !== undefined) {
    return <PollDrawer language={language} api={api} one={poll} actions={actions} close={close} />;
  }
  if (!open) {
    return null;
  }
  switch (editing) {
    case "announce":
      return <AnnounceDrawer {...shared} />;
    case "double":
      return <Doubles {...shared} pages={pages} now={now} />;
    case "give":
      return <GiveDrawer {...shared} />;
    default:
      return null;
  }
}
