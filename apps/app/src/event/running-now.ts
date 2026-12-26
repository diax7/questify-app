import type { MemberSession, SessionKind } from "@questify/shared";
import { pictureKind } from "#src/art/meaning.ts";
import { isFree } from "#src/event/next-stop.ts";
import { clockText, countsDown, type LiveState } from "#src/event/polls.ts";
import type { Category, Quest, QuestsView } from "#src/event/quests-api.ts";
import { isRehearsalStatus } from "#src/event/rehearsal.ts";
import type { Bilingual } from "#src/i18n/text.ts";

/** One thing that runs in the event at this moment and ends by itself (FR-806). */
export type Running = Readonly<{ id: string; endsAt: string }> &
  (
    | Readonly<{ kind: "poll"; title: Bilingual | null }>
    | Readonly<{ kind: "flash"; title: Bilingual; type: string }>
    | Readonly<{ kind: "boost"; title: Bilingual }>
    | Readonly<{ kind: "session"; title: Bilingual; about: SessionKind; place: Bilingual }>
  );

export type Sources = Readonly<{
  live: Pick<LiveState, "polls">;
  quests: QuestsView | null;
  sessions: readonly MemberSession[];
}>;

/** More of them would push everything else off the page; the agenda has them all. */
const SESSIONS_SHOWN = 2;

const ahead = (instant: string, now: number): boolean => Date.parse(instant) > now;

const questsOf = (view: QuestsView): readonly Quest[] =>
  view.categories.flatMap((category) => category.quests);

/** Before the start only the team that rehearses has open quests in its list (T-211), and for them they run. */
const plays = (statusNow: string): boolean => statusNow === "live" || isRehearsalStatus(statusNow);

/** A poll waits for this player until they have answered it; one they cannot see in their list has no name here. */
function pollRow(poll: LiveState["polls"][number], quests: readonly Quest[]): Running | null {
  const quest = quests.find((one) => one.id === poll.questId);
  if (quest?.state === "done") return null;
  return { kind: "poll", id: poll.questId, title: quest?.title ?? null, endsAt: poll.closesAt };
}

const flashRow = (quest: Quest): Running | null =>
  quest.flash === null || !isFree(quest)
    ? null
    : {
        kind: "flash",
        id: quest.id,
        title: quest.title,
        type: pictureKind(quest),
        endsAt: quest.flash.closesAt,
      };

/** Double points say something only while the category still has a quest to do. */
function boostRow(category: Category): Running | null {
  const open = category.quests.filter(isFree);
  const boost = category.boost ?? open.find((quest) => quest.boost !== null)?.boost ?? null;
  return boost === null || open.length === 0
    ? null
    : { kind: "boost", id: category.id, title: category.name, endsAt: boost.endsAt };
}

/** The sessions that have begun; the player's own first. */
const sessionRows = (sessions: readonly MemberSession[], now: number): readonly Running[] =>
  sessions
    .filter((session) => !ahead(session.startsAt, now) && ahead(session.endsAt, now))
    .sort((a, b) => Number(b.registered) - Number(a.registered))
    .slice(0, SESSIONS_SHOWN)
    .map(({ id, title, kind, place, endsAt }) => ({
      kind: "session",
      id,
      title,
      about: kind,
      place,
      endsAt,
    }));

/**
 * What runs now, the first to end first. `except` is the quest the page already puts forward as the next one: it says there
 * how long it still runs, so it is not named a second time. `now` is the server's clock.
 */
export function runningNow(
  { live, quests, sessions }: Sources,
  now: number,
  except?: string,
): readonly Running[] {
  const list = quests !== null && plays(quests.event.statusNow) ? questsOf(quests) : [];
  const rows = [
    ...live.polls.map((poll) => pollRow(poll, list)),
    ...list.filter((quest) => quest.id !== except).map(flashRow),
    ...(list.length === 0 ? [] : (quests?.categories ?? []).map(boostRow)),
    ...sessionRows(sessions, now),
  ];
  return rows
    .filter((row): row is Running => row !== null && ahead(row.endsAt, now))
    .sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt));
}

/** Whether the list knows every quest and all double points the live answer names; if not, it is worth reading again. */
export function knowsAll(
  view: QuestsView,
  live: Pick<LiveState, "polls" | "flash" | "boosts">,
): boolean {
  const quests = questsOf(view);
  const doubled = (id: string) =>
    view.categories.some(
      (one) => one.id === id && (one.boost ?? one.quests.find((quest) => quest.boost !== null)),
    );
  return (
    live.polls.every((poll) => quests.some((quest) => quest.id === poll.questId)) &&
    live.flash.every((flash) =>
      quests.some((quest) => quest.id === flash.questId && quest.flash),
    ) &&
    live.boosts.every((boost) => doubled(boost.categoryId))
  );
}

/** Until when a quest runs that is only there for a while and is open to this player; null for any other. */
export function flashEnd(view: QuestsView | null, questId: string): string | null {
  const quest = (view === null ? [] : questsOf(view)).find((one) => one.id === questId);
  return quest?.state === "open" ? (quest.flash?.closesAt ?? null) : null;
}

/** Whether a quest pays its points twice now. A stage's boost stands on each of its quests, where the trail reads it too. */
export function paysTwice(view: QuestsView | null, questId: string, now: number): boolean {
  const quest = (view === null ? [] : questsOf(view)).find((one) => one.id === questId);
  return quest?.state === "open" && quest.boost !== null && ahead(quest.boost.endsAt, now);
}

/** When the next quest opens that this player can still do; null when none is planned. */
export function nextOpening(view: QuestsView | null, now: number): string | null {
  const times = (view === null ? [] : questsOf(view))
    .filter((quest) => quest.state !== "done" && quest.state !== "paused")
    .flatMap((quest) =>
      quest.opensAt !== null && ahead(quest.opensAt, now) ? [quest.opensAt] : [],
    )
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  return times[0] ?? null;
}

const secondsTo = (endsAt: string, now: number): number => (Date.parse(endsAt) - now) / 1000;

/** The last ten minutes are counted down by the second, as a poll's are; before them, the time it ends says enough. */
export const secondsCount = (endsAt: string, now: number): boolean =>
  countsDown(secondsTo(endsAt, now));

/** "9:41" in the last ten minutes, null before them. */
export const lastMinutes = (endsAt: string, now: number): string | null =>
  secondsCount(endsAt, now) ? clockText(secondsTo(endsAt, now)) : null;
