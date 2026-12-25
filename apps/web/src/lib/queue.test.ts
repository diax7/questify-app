import type { Inbox } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { ControlView } from "#src/lib/control-room.ts";
import { QUEUE_ROWS, type QueueRead } from "#src/lib/overview.ts";
import { fullOf, linesOf, queueFrom } from "#src/lib/queue.ts";

const read = (kind: QueueRead["kind"], room = 6): QueueRead => ({ kind, path: "", room });
const idsOf = (kind: QueueRead["kind"], body: unknown, room?: number) =>
  linesOf(read(kind, room), body).map(({ id }) => id);

const ticket = (id: string, kind: string, createdAt: string) => ({ id, kind, createdAt });
const view = (players: number, limit: number | null) =>
  ({ counts: { players }, limit }) as unknown as ControlView;
const flag = (id: string, raisedAt: string) => ({ id, kind: "burst", raisedAt });

describe("help requests in the queue", () => {
  const body = {
    tickets: [
      ticket("late", "question", "2026-12-24T18:10:00Z"),
      ticket("gone", "prize", "2026-12-24T18:00:00Z"),
      ticket("early", "problem", "2026-12-24T18:05:00Z"),
    ],
    counts: { open: 3 },
  };

  it("leave the prize problems to their own rows, the oldest first", () => {
    expect(idsOf("request", body)).toEqual(["request-early", "request-late"]);
    expect(idsOf("prize", body)).toEqual(["prize-gone"]);
  });

  it("are no more than fit", () => {
    expect(idsOf("request", body, 1)).toEqual(["request-early"]);
  });

  it("carry the request itself, so it opens without another read", () => {
    expect(linesOf(read("prize"), body)).toEqual([
      { id: "prize-gone", kind: "prize", at: "2026-12-24T18:00:00Z", ticket: body.tickets[1] },
    ]);
  });
});

describe("people who ask to join", () => {
  it("are the ones nobody has decided on", () => {
    const requests = [
      { enrollmentId: "a", status: "pending", requestedAt: "2026-12-24T18:00:00Z" },
      { enrollmentId: "b", status: "declined", requestedAt: "2026-12-24T17:00:00Z" },
    ];
    expect(idsOf("join", { requests, pending: 1, nextCursor: null })).toEqual(["join-a"]);
  });
});

describe("cases", () => {
  it("come oldest first, though their list has the newest first", () => {
    const flags = [flag("2", "2026-12-24T19:00:00Z"), flag("1", "2026-12-24T18:00:00Z")];
    expect(idsOf("flag", { hold: false, flags, nextCursor: null })).toEqual(["flag-1", "flag-2"]);
  });

  it("never share an id with a submission of the same number", () => {
    const submissions = [{ id: "1", createdAt: "2026-12-24T18:00:00Z" }];
    expect(idsOf("submission", { submissions, nextCursor: null })).toEqual(["submission-1"]);
  });
});

describe("an answer that is not what it should be", () => {
  const kinds = ["prize", "request", "join", "submission", "flag"] as const;
  it.each(kinds)("gives no row: %s", (kind) => {
    for (const body of [undefined, null, {}, { tickets: "none", flags: "none" }]) {
      expect(linesOf(read(kind), body)).toEqual([]);
    }
  });
});

describe("the whole queue", () => {
  const inbox: Inbox = {
    tickets: { question: 1, problem: 0, prize: 0, report_player: 0 },
    withQuestify: 0,
    joinRequests: { pending: 3, private: true },
    submissions: 5,
    flags: 0,
  };
  const help = {
    read: read("request"),
    ok: true,
    body: { tickets: [ticket("a", "question", "2026-12-24T18:00:00Z")], counts: { open: 1 } },
  };
  const lost = { read: read("join"), ok: false, body: undefined };

  it("shows what came when one list could not be read, with the Inbox's own number", () => {
    const queue = queueFrom(inbox, [help, lost], QUEUE_ROWS);
    expect(queue?.lines.map(({ id }) => id)).toEqual(["request-a"]);
    // One question and five submissions: who asks to join is counted with the players.
    expect(queue?.count).toBe(6);
  });

  it("is no longer than its rows", () => {
    const three = ["1", "2", "3"].map((id) => ticket(id, "question", `2026-12-24T18:0${id}:00Z`));
    const many = { ...help, body: { tickets: three, counts: { open: 3 } } };
    expect(queueFrom(inbox, [many], 2)?.lines).toHaveLength(2);
  });

  it("is a failure, and never 'all clear', when something waits and no list could be read", () => {
    expect(queueFrom(inbox, [lost], QUEUE_ROWS)).toBeUndefined();
  });

  it("is empty when its lists are empty by now, or when nothing waited", () => {
    const empty = { ...help, body: { tickets: [], counts: { open: 0 } } };
    expect(queueFrom(inbox, [empty], QUEUE_ROWS)).toEqual({ lines: [], count: 0 });
    expect(queueFrom(inbox, [], QUEUE_ROWS)).toEqual({ lines: [], count: 0 });
  });
});

describe("a full event", () => {
  it("is one that takes nobody else, with both numbers", () => {
    expect(fullOf(view(500, 500))).toEqual({ players: 500, limit: 500 });
    expect(fullOf(view(512, 500))).toEqual({ players: 512, limit: 500 });
    expect(fullOf(view(499, 500))).toBeNull();
  });

  it("is none without a limit, and nothing is said while the numbers are not there", () => {
    expect(fullOf(view(500, null))).toBeNull();
    expect(fullOf(null)).toBeNull();
  });
});
