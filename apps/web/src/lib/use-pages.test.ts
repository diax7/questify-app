import { describe, expect, it } from "vitest";
import type { PostResult } from "#src/lib/post-json.ts";
import {
  afterNoAnswer,
  heldAfter,
  inFront,
  joinPages,
  pageSize,
  readUpTo,
  waitAsked,
  type Page,
  type Pages,
} from "#src/lib/use-pages.ts";

const slow = (details?: unknown) =>
  waitAsked({ ok: false, status: 429, body: { code: "rate_limited", details } });

describe("a list that reads itself again", () => {
  it("asks for everything that is shown, a page at least and one answer's worth at most", () => {
    expect(pageSize(0)).toBe(50);
    expect(pageSize(70)).toBe(70);
    expect(pageSize(350)).toBe(100);
    expect(pageSize(0, 100)).toBe(100);
  });

  it("waits as long as it was told when the API asks to slow down, a minute at most", () => {
    expect(slow({ retryAfterSeconds: 7 })).toBe(7_000);
    expect(slow({ retryAfterSeconds: 600 })).toBe(60_000);
    expect(slow({ retryAfterSeconds: 0 })).toBe(5_000);
    expect(slow()).toBe(5_000);
  });

  it("takes no other answer for a wish to slow down", () => {
    expect(waitAsked({ ok: true, status: 200, body: {} })).toBeNull();
    expect(waitAsked({ ok: false, status: 503, body: {} })).toBeNull();
    expect(waitAsked({ ok: false, status: 0, body: undefined })).toBeNull();
  });

  it("keeps the last rows and calls them late when a newer answer does not come, and fails without any", () => {
    const ready: Pages<{ id: string }, null> = {
      kind: "ready",
      rows: [{ id: "a" }],
      next: null,
      extra: null,
      at: new Date(0),
      late: false,
    };
    expect(afterNoAnswer(ready)).toEqual({ ...ready, late: true });
    expect(afterNoAnswer({ kind: "loading" })).toEqual({ kind: "failed" });
    expect(afterNoAnswer({ kind: "failed" })).toEqual({ kind: "failed" });
  });

  it("puts rows back in front, and none twice when a newer answer has brought it already", () => {
    const [a, b, c] = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(inFront([a, b], [c])).toEqual([a, b, c]);
    expect(inFront([a, b], [b, c])).toEqual([a, b, c]);
    expect(inFront([], [c])).toEqual([c]);
  });

  it("leaves the list that is open now alone when rows go back into one that was left", () => {
    const row = { id: "a" };
    const ready: Pages<{ id: string }, null> = {
      kind: "ready",
      rows: [],
      next: null,
      extra: null,
      at: new Date(0),
      late: false,
    };
    const open = { of: "/pending", pages: ready, extra: null };
    const putBack = (before: Pages<{ id: string }, null>) =>
      before.kind === "ready" ? { ...before, rows: inFront([row], before.rows) } : before;
    expect(heldAfter(open, "/unseen", putBack)).toBe(open);
    expect(heldAfter(open, "/pending", putBack).pages).toEqual({ ...ready, rows: [row] });
    expect(heldAfter(open, "/unseen", () => ready)).toEqual({ ...open, of: "/unseen" });
  });

  it("shows two lists as one, waits for both, and shows a row that moved on only where it is now", () => {
    type Row = Readonly<{ id: string; state: string }>;
    const list = (rows: readonly Row[], at: number, late = false): Pages<Row, null> => ({
      kind: "ready",
      rows,
      next: null,
      extra: null,
      at: new Date(at),
      late,
    });
    const coming = list(
      [
        { id: "a", state: "scheduled" },
        { id: "b", state: "scheduled" },
      ],
      2000,
    );
    const past = list([{ id: "a", state: "sent" }], 1000, true);
    expect(joinPages(coming, past)).toEqual({
      ...list(
        [
          { id: "b", state: "scheduled" },
          { id: "a", state: "sent" },
        ],
        1000,
        true,
      ),
    });
    expect(joinPages({ kind: "loading" }, past)).toEqual({ kind: "loading" });
    expect(joinPages({ kind: "loading" }, { kind: "failed" })).toEqual({ kind: "failed" });
  });
});

/** An API that holds `total` rows and gives as many as it is asked for, from where the last answer ended. */
const holding = (total: number, broken = Number.POSITIVE_INFINITY) => {
  const asked: string[] = [];
  const ask = (query: string): Promise<PostResult> => {
    asked.push(query);
    const params = new URLSearchParams(query);
    const from = Number(params.get("cursor") ?? 0);
    const to = Math.min(total, from + Number(params.get("limit") ?? 50));
    const rows = Array.from({ length: to - from }, (_, at) => ({ id: String(from + at) }));
    return Promise.resolve(
      asked.length >= broken
        ? { ok: false, status: 503, body: {} }
        : { ok: true, status: 200, body: { rows, next: to < total ? String(to) : null } },
    );
  };
  return { asked, ask };
};
const read = (body: unknown) =>
  ({ ...(body as object), extra: null }) as Page<{ id: string }, null>;

describe("a list that is read again as far as it was shown", () => {
  const how = {
    read,
    after: (next: string) => `cursor=${next}`,
    least: 50,
    stop: () => false,
  };

  it("takes one answer when one holds everything in sight", async () => {
    const { ask, asked } = holding(400);
    const { page } = await readUpTo(70, { ...how, ask });
    expect(page?.rows).toHaveLength(70);
    expect(page?.next).toBe("70");
    expect(asked).toEqual(["limit=70"]);
  });

  it("asks on until every row that was in sight is there again, and says where the next ones start", async () => {
    const { ask, asked } = holding(400);
    const { page } = await readUpTo(230, { ...how, ask });
    expect(page?.rows).toHaveLength(250);
    expect(page?.rows[249]).toEqual({ id: "249" });
    expect(page?.next).toBe("250");
    expect(asked).toEqual(["limit=100", "limit=100&cursor=100", "limit=50&cursor=200"]);
  });

  it("leaves the size out for an API whose answers have one of their own", async () => {
    const { ask, asked } = holding(400);
    await readUpTo(70, { ...how, sized: false, ask });
    expect(asked).toEqual(["", "cursor=50"]);
  });

  it("ends with the list, also when it has become shorter", async () => {
    const { ask } = holding(120);
    const { page } = await readUpTo(230, { ...how, ask });
    expect(page?.rows).toHaveLength(120);
    expect(page?.next).toBeNull();
  });

  it("gives nothing when one of the answers does not come, or nobody waits any more", async () => {
    const half = await readUpTo(230, { ...how, ...holding(400, 2) });
    expect(half.page).toBeUndefined();
    expect(half.result.ok).toBe(false);
    const left = await readUpTo(230, { ...how, ...holding(400), stop: () => true });
    expect(left.page).toBeUndefined();
  });
});
