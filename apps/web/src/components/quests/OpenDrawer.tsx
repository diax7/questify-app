"use client";

import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { AnswersDrawer } from "#src/components/quests/AnswersDrawer.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { QuestDrawer } from "#src/components/quests/QuestDrawer.tsx";
import type { Around } from "#src/components/quests/quest-part.tsx";
import { StageDrawer } from "#src/components/quests/StageDrawer.tsx";
import { TagsDrawer } from "#src/components/quests/TagsDrawer.tsx";
import type { QuestMenus } from "#src/components/quests/use-quest-menus.tsx";
import { PollDrawer } from "#src/components/run/PollDrawer.tsx";
import { moveTargets } from "#src/lib/nfc-tags.ts";
import type { About, QuestOpen } from "#src/lib/quest-open.ts";
import type { TrailQuest } from "#src/lib/quest-trail.ts";
import { textFor } from "#src/lib/quests.ts";
import type { RoomStage } from "#src/lib/room.ts";

type Opens<Kind extends QuestOpen["kind"]> = Readonly<{
  place: Place;
  opened: Extract<QuestOpen, { kind: Kind }>;
  rows: readonly TrailQuest[];
  around: Around;
  time: RoomStage;
  menus: QuestMenus;
  close: () => void;
  done: (says: string) => void;
}>;

const rowOf = (rows: readonly TrailQuest[], id: string | undefined): TrailQuest | undefined =>
  rows.find(({ quest }) => quest.id === id);

function OpenStage({ place, opened, around, time, menus, close, done }: Opens<"stage">) {
  const { stage } = opened;
  return (
    <StageDrawer
      key={stage?.id ?? "new"}
      {...place}
      stage={stage}
      stages={around.stages}
      live={time === "live"}
      menu={stage === null ? [] : menus.stageMenu(stage, true)}
      close={close}
      done={done}
    />
  );
}

function OpenQuest({ place, opened, rows, around, time, menus, close, done }: Opens<"quest">) {
  const { quest, like, stageId } = opened;
  const row = rowOf(rows, quest?.id);
  return (
    <QuestDrawer
      key={quest?.id ?? `new:${like?.id ?? ""}`}
      {...place}
      start={{ quest, like, stageId }}
      around={around}
      live={time === "live"}
      menu={row === undefined ? [] : menus.questMenu(row, true)}
      close={close}
      done={done}
    />
  );
}

/** What came of a quest: its votes, its answers, its tags. */
function OpenAbout({ place, opened, rows, around, time, menus, close }: Opens<About>) {
  const { quest, kind } = opened;
  const { language } = place;
  const one = { language, api: eventApi(place), close };
  const row = rowOf(rows, quest.id);
  if (kind === "answers") {
    return <AnswersDrawer {...one} questId={quest.id} title={textFor(quest.title, language)} />;
  }
  if (kind === "tags") {
    const targets = moveTargets(around.stages, quest.id);
    return <TagsDrawer {...one} quest={quest} targets={targets} over={time === "over"} />;
  }
  return row === undefined ? null : <PollDrawer {...one} one={row} actions={menus.room} />;
}

/** The one drawer the address opens over the trail: a quest, a stage, or what came of a quest. */
export function OpenDrawer({ opened, ...rest }: Opens<QuestOpen["kind"]>) {
  switch (opened.kind) {
    case "stage":
      return <OpenStage {...rest} opened={opened} />;
    case "quest":
      return <OpenQuest {...rest} opened={opened} />;
    default:
      return <OpenAbout {...rest} opened={opened} />;
  }
}
