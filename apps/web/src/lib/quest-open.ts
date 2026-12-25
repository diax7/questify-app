import type { CategoryView, QuestView } from "#src/lib/quests.ts";
import type { RoomStage } from "#src/lib/room.ts";

/**
 * What the page of quests has open over it, by its address: a new quest (`?new=1`, with `in` its stage or `like` the
 * quest it is copied from), one that is there (`?edit={id}`), a stage (`?stage=new` or its id), and what came of a quest
 * (`?votes=`, `?answers=`, `?tags={id}`). The control room and the overview link to the first two.
 */
export const QUEST_ADDRESS = [
  "new",
  "in",
  "like",
  "edit",
  "stage",
  "votes",
  "answers",
  "tags",
] as const;
export type QuestAddress = (typeof QUEST_ADDRESS)[number];

/** What came of a quest, and its tags: each a drawer of its own. */
const ABOUT = ["votes", "answers", "tags"] as const;
export type About = (typeof ABOUT)[number];

export const NEW_STAGE = "new";

export type QuestOpen =
  | Readonly<{ kind: "quest"; quest: QuestView | null; like: QuestView | null; stageId: string }>
  | Readonly<{ kind: "stage"; stage: CategoryView | null }>
  | Readonly<{ kind: About; quest: QuestView }>;

type Read = (name: QuestAddress) => string | null;

/** The one quest the address is about; null when it names none. */
export function namedQuest(read: Read): string | null {
  for (const name of ["edit", "like", ...ABOUT] as const) {
    const id = read(name);
    if (id !== null) {
      return id;
    }
  }
  return null;
}

/** The kinds whose votes, answers or tags can be looked at. */
const HAS: Readonly<Record<About, (quest: QuestView) => boolean>> = {
  votes: ({ type }) => type === "vote",
  answers: ({ type }) => type === "survey",
  tags: ({ type }) => type === "scan_qr",
};

type There = Readonly<{
  stages: readonly CategoryView[];
  /** The quest the address names, while it is there. */
  quest: QuestView | null;
  /** The stage the address names, while it is there. */
  stage: CategoryView | null;
  time: RoomStage;
}>;

function newQuest(read: Read, { stages, quest }: There): QuestOpen | null {
  if (read("like") !== null) {
    return quest && { kind: "quest", quest: null, like: quest, stageId: quest.categoryId };
  }
  const asked = read("in");
  // The trail grows at its end.
  const into = stages.find(({ id }) => id === asked) ?? stages.at(-1);
  return into === undefined ? null : { kind: "quest", quest: null, like: null, stageId: into.id };
}

/** What the address opens that changes the event; nothing once it is over. */
function editing(read: Read, there: There): QuestOpen | null {
  const { quest, stage } = there;
  if (read("new") !== null) {
    return newQuest(read, there);
  }
  if (read("stage") !== null) {
    return stage === null && read("stage") !== NEW_STAGE ? null : { kind: "stage", stage };
  }
  return read("edit") === null || quest === null
    ? null
    : { kind: "quest", quest, like: null, stageId: quest.categoryId };
}

/** Whether the address asks for anything at all to be open. */
export const asksToOpen = (read: Read): boolean =>
  QUEST_ADDRESS.some((name) => read(name) !== null);

/** What the address opens; null when what it names is not there, or cannot be changed any more. */
export function openOn(read: Read, there: There): QuestOpen | null {
  const about = ABOUT.find((name) => read(name) !== null);
  if (about !== undefined) {
    const { quest } = there;
    return quest !== null && HAS[about](quest) ? { kind: about, quest } : null;
  }
  return there.time === "over" ? null : editing(read, there);
}
