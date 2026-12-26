import type { Category, Quest, QuestsView } from "#src/event/quests-api.ts";

/** A quest as the list's reader gives it: open, and with nothing special about it. A test names only what it is about. */
export const aQuest = (id: string, fields: Partial<Quest> = {}): Quest => ({
  id,
  title: { ar: null, en: id },
  description: { ar: null, en: null },
  type: "enter_code",
  points: 10,
  repeatCap: 1,
  opensAt: null,
  closesAt: null,
  done: 0,
  earned: 0,
  verification: [],
  state: "open",
  waiting: 0,
  waitingPoints: null,
  livePoll: false,
  skipped: false,
  lock: null,
  steps: null,
  item: null,
  place: null,
  placeName: null,
  minutes: null,
  difficulty: null,
  tip: null,
  meet: null,
  game: null,
  submission: null,
  communityLock: null,
  flash: null,
  boost: null,
  firstBonus: null,
  ...fields,
});

/** A stage without a rule of its own. */
export const aStage = (
  id: string,
  quests: readonly Quest[],
  rules: Partial<Category> = {},
): Category => ({
  id,
  name: { ar: null, en: id },
  orderMode: "any",
  opensAt: null,
  unlockAfter: null,
  bonus: { points: 0, earned: 0, settled: false, item: null },
  refresh: "none",
  resetsAt: null,
  communityLock: null,
  boost: null,
  quests,
  ...rules,
});

/** A live event's list. It names no next quest, as an older server does not: a test about that adds `upNextId`. */
export const aList = (...categories: readonly Category[]): QuestsView => ({
  event: { statusNow: "live", timezone: "Asia/Riyadh", startsAt: null, endsAt: null },
  categories,
});
