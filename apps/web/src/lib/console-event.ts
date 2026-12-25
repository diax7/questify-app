import type { ActivationView } from "#src/lib/activation.ts";
import {
  limitBodyOf,
  readConsoleEvent,
  type ConsoleEvent,
  type LimitDraft,
} from "#src/lib/console.ts";
import { readEventOversight, type EventOversight } from "#src/lib/console-organizers.ts";
import { isRecord } from "#src/lib/is-record.ts";

/** What the console knows about one event: how it stands with Questify, and what the team can do about it. */
export type EventAnswer = Readonly<{
  view: ConsoleEvent;
  /** The add-ons there are. */
  available: readonly string[];
  oversight: EventOversight;
}>;

export const eventPath = (id: string): string => `/v1/admin/events/${encodeURIComponent(id)}`;

/** `GET` of an event's address; undefined when the answer is not the expected shape. */
export function readEventAnswer(body: unknown): EventAnswer | undefined {
  if (!isRecord(body) || !Array.isArray(body["availableAddons"])) {
    return undefined;
  }
  const view = readConsoleEvent(body["event"]);
  const oversight = readEventOversight(body["event"]);
  return view === undefined || oversight === undefined
    ? undefined
    : {
        view,
        oversight,
        available: body["availableAddons"].filter((one): one is string => typeof one === "string"),
      };
}

/** What an event was sold with: how many can play, and the add-ons. */
export type Sold = Readonly<{ limit: LimitDraft; addons: readonly string[] }>;

export const soldOf = ({ limit, addons }: Pick<ActivationView, "limit" | "addons">): Sold => ({
  limit: { mode: limit.mode, value: limit.value === null ? "" : String(limit.value) },
  addons,
});

/** A limit is chosen, and how many it is is not. */
export const lacksNumber = ({ limit }: Sold): boolean =>
  limit.mode !== "none" && !(Number(limit.value) >= 1);

type Call = Readonly<{ method: "PUT" | "DELETE"; path: string; payload?: object }>;

/** The calls that turn what an activated event has into what the admin chose, the limit first (FR-1729). */
export function callsFor(view: ConsoleEvent, chosen: Sold): readonly Call[] {
  const path = eventPath(view.event.id);
  const now = soldOf(view);
  const limit = limitBodyOf(chosen.limit);
  const same = JSON.stringify(limit) === JSON.stringify(limitBodyOf(now.limit));
  const others = (from: Sold, not: Sold) =>
    from.addons.filter((one) => !not.addons.includes(one)).map((one) => `${path}/addons/${one}`);
  return [
    ...(same ? [] : [{ method: "PUT" as const, path: `${path}/limit`, payload: limit }]),
    ...others(chosen, now).map((one) => ({ method: "PUT" as const, path: one })),
    ...others(now, chosen).map((one) => ({ method: "DELETE" as const, path: one })),
  ];
}
