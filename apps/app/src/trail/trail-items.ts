import type { MemberSponsor } from "@questify/shared";
import type { Category } from "#src/event/quests-api.ts";
import type { SponsorLookup } from "#src/event/sponsors.ts";
import { isNamed, stageOf, type StageView } from "#src/trail/stage-state.ts";
import { stopOf, type Speech, type StopView } from "#src/trail/stop-state.ts";
import {
  rowsOf,
  stonesOf,
  type EndRow,
  type Stage,
  type StageRow,
  type Stone,
  type StopRow,
  type TrailRow,
} from "#src/trail/trail-path.ts";
import { roomOfEnd, roomOfSign, roomOfStop } from "#src/trail/trail-room.ts";

type Common = Readonly<{ id: string; stones: readonly Stone[] }>;
export type SignItem = Common &
  Readonly<{ kind: "stage"; row: StageRow; view: StageView; sponsor: MemberSponsor | undefined }>;
export type StopItem = Common &
  Readonly<{ kind: "stop"; row: StopRow; view: StopView; sponsor: MemberSponsor | undefined }>;
export type EndItem = Common & Readonly<{ kind: "end"; row: EndRow }>;
/** One row of the trail with everything it shows. */
export type TrailItem = SignItem | StopItem | EndItem;

/** What a trail is made from. */
export type Trail = Readonly<{
  stages: readonly Stage[];
  /** The quest that is the next stop. */
  nextId: string | null;
  /** Every quest is finished: the gate at its end stands open. */
  open: boolean;
  speech: Speech;
  sponsors: SponsorLookup;
  /** Of the road's column. */
  width: number;
  /** The phone's text size, 1 to 1.4. */
  words: number;
  /** How high the part of the screen is that shows it. */
  view: number;
}>;

/** The whole trail as a list draws it, from the first sign to the gate. */
export function trailOf(trail: Trail): readonly TrailItem[] {
  const { stages, nextId, open, speech, sponsors, width, words } = trail;
  const signs = new Map<string, StageView>();
  for (const { category } of stages) {
    const sign = stageOf(category, speech, sponsors.of("category", category.id));
    if (isNamed(sign, stages.length)) signs.set(category.id, sign);
  }
  const quests = stages.flatMap(({ category }) => category.quests);
  const stops = new Map(
    quests.map((quest) => [quest.id, stopOf(quest, speech, sponsors.of("quest", quest.id))]),
  );
  const more = (id: string): number => {
    const stop = stops.get(id);
    if (stop !== undefined)
      return roomOfStop(
        stop,
        sponsors.of("quest", id),
        id === nextId ? { width, words } : undefined,
      );
    const sign = signs.get(id);
    return sign === undefined
      ? roomOfEnd(open)
      : roomOfSign(sign, sponsors.of("category", id), width);
  };
  const itemOf = (row: TrailRow, stones: readonly Stone[]): TrailItem | null => {
    if (row.kind === "end") return { kind: "end", id: "end", row, stones };
    if (row.kind === "stage") {
      const { id } = row.stage.category;
      const view = signs.get(id);
      if (view === undefined) return null;
      return { kind: "stage", id, row, stones, view, sponsor: sponsors.of("category", id) };
    }
    const { id } = row.quest;
    const view = stops.get(id);
    if (view === undefined) return null;
    return { kind: "stop", id, row, stones, view, sponsor: sponsors.of("quest", id) };
  };
  const signed = (id: string): boolean => signs.has(id);
  const rows = rowsOf({ stages, nextId, words, more, signed, view: trail.view });
  const stones = stonesOf(rows, width);
  return rows.map((row, at) => itemOf(row, stones[at] ?? [])).filter((item) => item !== null);
}

/** Whether something on the trail counts time, so it has to be told anew each minute. */
export const countsTime = (stages: readonly Pick<Category, "resetsAt" | "quests">[]): boolean =>
  stages.some(
    ({ resetsAt, quests }) =>
      resetsAt !== null ||
      quests.some((quest) => quest.flash !== null || quest.state === "not_yet"),
  );

/** The road is behind the player. Not in a draft: the event's own team walks it before the start (a rehearsal, T-211). */
export const isOver = (statusNow: string): boolean =>
  statusNow === "ended" || statusNow === "archived";
