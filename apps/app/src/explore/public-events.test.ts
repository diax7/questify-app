import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "#src/api/client.ts";
import { appendEvents, fetchPublicPage, listedEvents } from "#src/explore/public-events.ts";

const sent = (id: string) => ({ id, joinCode: id.toUpperCase(), name: { ar: null, en: id } });
/** How an entry that says no more than its name is read. */
const event = (id: string) => ({
  ...sent(id),
  venue: { ar: null, en: null },
  timezone: "Asia/Riyadh",
  startsAt: null,
  endsAt: null,
  statusNow: "scheduled",
  banner: null,
});
const ok = (body: unknown): ApiResult => ({
  kind: "ok",
  status: 200,
  body,
  headers: new Headers(),
});
const clientAnswering = (...answers: ApiResult[]) => {
  const request = vi.fn();
  for (const answer of answers) request.mockResolvedValueOnce(answer);
  return { request };
};

describe("fetchPublicPage", () => {
  it("reads the first page without a cursor and the next one with its cursor encoded", async () => {
    const client = clientAnswering(
      ok({ events: [sent("a")], nextCursor: "c/1" }),
      ok({ events: [sent("b")], nextCursor: "" }),
    );
    await expect(fetchPublicPage(client, null)).resolves.toEqual({
      kind: "page",
      events: [event("a")],
      next: "c/1",
    });
    await expect(fetchPublicPage(client, "c/1")).resolves.toEqual({
      kind: "page",
      events: [event("b")],
      next: null,
    });
    expect(client.request).toHaveBeenNthCalledWith(1, {
      method: "GET",
      path: "/v1/public/events",
    });
    expect(client.request).toHaveBeenNthCalledWith(2, {
      method: "GET",
      path: "/v1/public/events?cursor=c%2F1",
    });
  });

  it("answers failed for a network error, an error answer and a body that is not an object", async () => {
    const refused: ApiResult = {
      kind: "error",
      status: 500,
      code: "internal",
      message: null,
      details: {},
      headers: new Headers(),
    };
    for (const answer of [{ kind: "network" } as const, refused, ok(null), ok("text")]) {
      await expect(fetchPublicPage(clientAnswering(answer), null)).resolves.toEqual({
        kind: "failed",
      });
    }
  });
});

describe("a later page", () => {
  it("stands behind the ones before it, and an event only once", () => {
    const shown = [event("a"), event("b")];
    expect(appendEvents(shown, [event("b"), event("c")]).map(({ id }) => id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(appendEvents([], [event("a")])).toEqual([event("a")]);
    expect(appendEvents(shown, [])).toEqual(shown);
  });
});

describe("listedEvents", () => {
  it("keeps entries with an id, a join code and a name, and drops the rest", () => {
    expect(listedEvents([sent("a"), { id: 1 }, null, { ...sent("b"), name: "x" }])).toEqual([
      event("a"),
    ]);
    expect(listedEvents("nope")).toEqual([]);
  });

  it("reads where and when it is, and asks for a picture only where there is one", () => {
    const venue = { ar: null, en: "Old Town" };
    const startsAt = "2027-01-02T13:00:00.000Z";
    const [pictured, plain] = listedEvents([
      { ...sent("a"), venue, startsAt, statusNow: "live", branding: { banner: "a.webp" } },
      { ...sent("b"), branding: { banner: null } },
    ]);
    expect(pictured).toMatchObject({ venue, startsAt, statusNow: "live" });
    expect(pictured?.banner).toContain("/A/");
    expect(plain?.banner).toBeNull();
  });
});
