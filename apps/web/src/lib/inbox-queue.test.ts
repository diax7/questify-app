import { describe, expect, it } from "vitest";
import { EVENT_PAGES } from "#src/lib/dashboard-nav.ts";
import type { FlagLine } from "#src/lib/flags.ts";
import { QUEUE_ROWS, queueGroups, type QueueLists } from "#src/lib/inbox-queue.ts";
import type { JoinRequest } from "#src/lib/join-requests.ts";
import type { QueueItem } from "#src/lib/submissions.ts";
import type { TeamTicket } from "#src/lib/tickets.ts";

const none = { rows: [], next: null };
const EMPTY: QueueLists = { tickets: none, requests: none, flags: none, submissions: none };
const ticket = (id: string, kind: string, createdAt = "2030-01-02") =>
  ({ id, kind, createdAt }) as TeamTicket;
const flag = (id: string, raisedAt: string | null) => ({ id, raisedAt }) as FlagLine;
const sent = (id: string, createdAt: string) => ({ id, createdAt }) as QueueItem;
const groups = (lists: Partial<QueueLists>) => queueGroups({ ...EMPTY, ...lists });
const keys = (lists: Partial<QueueLists>) =>
  groups(lists).flatMap(({ entries }) => entries.map(({ key }) => key));

describe("the queue of everything that waits", () => {
  it("is empty when nothing waits", () => {
    expect(groups({})).toEqual([]);
  });

  it("puts prize problems first, then help, join requests, cases and submissions", () => {
    expect(
      keys({
        submissions: { rows: [sent("3", "2030-01-01")], next: null },
        flags: { rows: [flag("9", "2030-01-01")], next: null },
        requests: { rows: [{ id: "e1", requestedAt: "2030-01-01" } as JoinRequest], next: null },
        tickets: { rows: [ticket("1", "question"), ticket("2", "prize")], next: null },
      }),
    ).toEqual(["ticket-2", "ticket-1", "request-e1", "flag-9", "submission-3"]);
  });

  it("lists its kinds in the order of the tabs over it", () => {
    const beside = EVENT_PAGES.filter((row) => "parent" in row && row.parent === "inbox");
    const kinds = groups({
      tickets: { rows: [ticket("1", "question")], next: null },
      flags: { rows: [flag("9", null)], next: null },
      submissions: { rows: [sent("3", "2030-01-01")], next: null },
    });
    expect(kinds.map(({ page }) => page)).toEqual(beside.map(({ slug }) => `/${slug}`));
  });

  it("turns the cases around, which the API lists newest first", () => {
    const rows = [flag("9", "2030-01-03"), flag("8", "2030-01-01"), flag("7", null)];
    expect(keys({ flags: { rows, next: null } })).toEqual(["flag-7", "flag-8", "flag-9"]);
  });

  it("heads each kind with its number and since when the oldest has waited", () => {
    const [help, flagged] = groups({
      // A prize problem stands first, and the question under it has waited longer.
      tickets: {
        rows: [ticket("1", "question", "2030-01-01"), ticket("2", "prize", "2030-01-02")],
        next: null,
      },
      flags: { rows: [flag("9", "2030-01-03"), flag("8", null)], next: null },
    });
    expect(help).toMatchObject({ title: "studio.menu.support", count: 2, oldest: "2030-01-01" });
    expect(flagged).toMatchObject({ title: "studio.menu.flagged", count: 2, oldest: "2030-01-03" });
  });
});

describe("a kind of which more waits than the queue shows", () => {
  const rows = Array.from({ length: QUEUE_ROWS + 1 }, (_, at) => ticket(String(at), "problem"));

  it("leaves the rest to its own page", () => {
    const [long] = groups({ tickets: { rows, next: null } });
    expect(long).toMatchObject({ page: "/help", more: true, count: QUEUE_ROWS + 1 });
    expect(long?.entries).toHaveLength(QUEUE_ROWS);
    const [whole] = groups({ tickets: { rows: rows.slice(0, QUEUE_ROWS), next: null } });
    expect(whole).toMatchObject({ more: false, count: QUEUE_ROWS });
  });

  it("takes its number from the server while only a part of it was read", () => {
    const part = { rows: rows.slice(0, 2), next: "2" };
    expect(groups({ tickets: { ...part, total: 140 } })[0]?.count).toBe(140);
    expect(groups({ tickets: part })[0]?.count).toBeUndefined();
  });

  it("does not guess the oldest case from the newest ones", () => {
    const [cases] = groups({ flags: { rows: [flag("9", "2030-01-03")], next: "9" } });
    expect(cases).toMatchObject({ oldest: null, more: true });
  });

  it("stays while its next rows are on the way", () => {
    expect(groups({ submissions: { rows: [], next: "2", total: 40 } })).toHaveLength(1);
  });
});
