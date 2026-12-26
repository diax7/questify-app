import { DEFAULT_TERMS } from "@questify/shared";
import { describe, expect, it, vi } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import { configKeyOf } from "#src/config/remote.ts";
import { HOMES_KEY } from "#src/event/kept-homes.ts";
import { RECENT_KEY, type KeyValueStore } from "#src/event/launch.ts";
import { keptMyEvents, loadInvitations, loadMyEvents } from "#src/home/home-reads.ts";

const ok = (body: unknown, headers = new Headers()): AuthedResult => ({
  kind: "ok",
  status: 200,
  body,
  headers,
});
const sessionAnswering = (...answers: AuthedResult[]) => {
  const request = vi.fn();
  for (const answer of answers) request.mockResolvedValueOnce(answer);
  return { request };
};
/** A phone that keeps these values, each under its key. */
const phoneWith = (kept: Record<string, unknown> = {}): KeyValueStore => ({
  getItem: async (key) => (key in kept ? JSON.stringify(kept[key]) : null),
  setItem: async () => undefined,
  removeItem: async () => undefined,
});
const event = (id: string, more: Record<string, unknown> = {}) => ({
  id,
  joinCode: id.toUpperCase(),
  name: { ar: null, en: id },
  statusNow: "live",
  status: "active",
  ...more,
});
const OPEN_SHOP = { state: "open", closesAt: null, deskEndsAt: null };
/** An event's Home as the server sends it. */
const homeOf = (id: string, more: Record<string, unknown> = {}) => ({
  event: {
    id,
    name: { ar: null, en: id },
    venue: { ar: null, en: "Old Town" },
    startsAt: "2026-12-24T10:00:00.000Z",
    endsAt: "2026-12-24T22:00:00.000Z",
    timezone: "Asia/Riyadh",
    statusNow: "live",
  },
  standing: { status: "active", score: 90, balance: 40, questsDone: 1, questsTotal: 3 },
  upNext: null,
  rankingOn: true,
  help: { unread: 0 },
  shopWindow: OPEN_SHOP,
  ...more,
});
const homes = (...bodies: ReturnType<typeof homeOf>[]) => ({
  [HOMES_KEY]: Object.fromEntries(bodies.map((body) => [body.event.id, { at: 1, body }])),
  [RECENT_KEY]: Object.fromEntries(bodies.map((body, order) => [body.event.id, order + 1])),
});
const readWith = async (rows: readonly unknown[], store: KeyValueStore) =>
  (await loadMyEvents(sessionAnswering(ok({ events: rows })), store))?.events ?? [];

describe("loadMyEvents", () => {
  it("returns the events and when each was opened last on this phone", async () => {
    const read = await loadMyEvents(
      sessionAnswering(ok({ events: [event("a"), event("b")] })),
      phoneWith({ [RECENT_KEY]: { a: 5, b: 9 } }),
    );
    expect(read?.events.map((one) => one.id)).toEqual(["a", "b"]);
    expect(read?.recent).toEqual({ a: 5, b: 9 });
    expect(RECENT_KEY).toBe("questify.recentEvents");
  });

  it("returns no time when none was opened here", async () => {
    const read = await loadMyEvents(sessionAnswering(ok({ events: [event("a")] })), phoneWith());
    expect(read?.recent).toEqual({});
  });

  it("tells how far the server's clock is ahead of this phone's, and nothing where it does not say", async () => {
    const ahead = new Headers({ date: new Date(Date.now() + 7_200_000).toUTCString() });
    const body = { events: [event("a")] };
    const [told, untold] = await Promise.all([
      loadMyEvents(sessionAnswering(ok(body, ahead)), phoneWith()),
      loadMyEvents(sessionAnswering(ok(body)), phoneWith()),
    ]);
    expect(Math.abs((told?.clockOffsetMs ?? 0) - 7_200_000)).toBeLessThan(5_000);
    expect(untold?.clockOffsetMs).toBe(0);
  });

  it("returns an empty list as empty, and a failed or odd read as null", async () => {
    const store = phoneWith();
    expect((await loadMyEvents(sessionAnswering(ok({ events: [] })), store))?.events).toEqual([]);
    for (const answer of [{ kind: "network" } as const, { kind: "signed_out" } as const, ok({})]) {
      await expect(loadMyEvents(sessionAnswering(answer), store)).resolves.toBeNull();
    }
  });

  it("reads again on every call, so a later read shows a changed list", async () => {
    const session = sessionAnswering(
      ok({ events: [event("a")] }),
      ok({ events: [event("a"), event("b")] }),
    );
    const store = phoneWith();
    expect((await loadMyEvents(session, store))?.events).toHaveLength(1);
    expect((await loadMyEvents(session, store))?.events).toHaveLength(2);
    expect(session.request).toHaveBeenCalledTimes(2);
  });
});

const paid = (id: string) => event(id, { score: 90, balance: 40 });

describe("what stands beside an event's name", () => {
  it("is its place, and whether it is a rehearsal", async () => {
    const venue = { ar: "البلدة القديمة", en: "Old Town" };
    const [real, tried] = await readWith(
      [event("a", { venue, rehearsal: false }), event("b", { rehearsal: true })],
      phoneWith(),
    );
    expect(real).toMatchObject({ venue, rehearsal: false });
    expect(tried).toMatchObject({ venue: { ar: null, en: null }, rehearsal: true });
  });

  it("is what can be spent where this phone knows of an open shop, else what was earned in all", async () => {
    const phone = phoneWith(
      homes(
        homeOf("open"),
        homeOf("closed", { shopWindow: { ...OPEN_SHOP, state: "closed" } }),
        homeOf("without", { shopWindow: null }),
      ),
    );
    const rows = await readWith(
      [paid("open"), paid("closed"), paid("without"), paid("new")],
      phone,
    );
    const earned = { amount: 90, spendable: false, icon: "coin" };
    expect(rows.map(({ points }) => points)).toEqual([
      { amount: 40, spendable: true, icon: "coin" },
      earned,
      earned,
      earned,
    ]);
    // Nothing was earned yet, or a server that says nothing: no number at all.
    const [fresh, unsaid] = await readWith(
      [event("fresh", { score: 0, balance: 0 }), event("unsaid")],
      phone,
    );
    expect([fresh?.points, unsaid?.points]).toEqual([null, null]);
  });

  it("is its own picture where the server says that it has one", async () => {
    const pictured = event("a", { branding: { banner: "0a1b2c" } });
    const [own, without, unsaid] = await readWith(
      [pictured, event("b", { branding: { banner: null } }), event("c")],
      phoneWith(),
    );
    expect(own?.banner).toBe("/v1/public/events/A/images/banner?size=medium");
    expect([without?.banner, unsaid?.banner]).toEqual([null, null]);
  });

  it("stands without a number to spend when what the phone kept cannot be read", async () => {
    const broken: KeyValueStore = {
      ...phoneWith(),
      getItem: async (key) => (key === RECENT_KEY ? '{"a":1}' : "{broken"),
    };
    expect((await readWith([event("a", { balance: 3 })], broken))[0]).toMatchObject({
      banner: null,
      points: null,
    });
  });
});

/** The least an event's configuration says. */
const BARE = { schemaVersion: 1, features: {}, tuning: {}, legal: { documents: [] } };

const terms = (icon: string) => ({
  ...DEFAULT_TERMS,
  currency: { ...DEFAULT_TERMS.currency, icon },
});
const phoneShowing = (icon: string) =>
  phoneWith({
    ...homes(homeOf("a")),
    [configKeyOf("a")]: { etag: null, body: { ...BARE, terms: terms(icon) } },
  });
const iconIn = async (read: Promise<Awaited<ReturnType<typeof loadMyEvents>>>) =>
  (await read)?.events[0]?.points?.icon;
const listed = (store: KeyValueStore) =>
  loadMyEvents(sessionAnswering(ok({ events: [event("a", { score: 90, balance: 40 })] })), store);

describe("the picture of an event's points", () => {
  it("is its own once this phone knows it, in the list and before the list is there", async () => {
    expect(await iconIn(listed(phoneShowing("gem")))).toBe("gem");
    expect(await iconIn(keptMyEvents(phoneShowing("gem")))).toBe("gem");
  });

  it("is the coin for one this version has no picture of", async () => {
    expect(await iconIn(listed(phoneShowing("rocket")))).toBe("coin");
  });
});

describe("keptMyEvents", () => {
  it("are the events that were opened here, as their own Home said", async () => {
    const phone = phoneWith(
      homes(homeOf("a"), homeOf("b", { standing: { status: "pending", waitlisted: true } })),
    );
    const kept = await keptMyEvents(phone);
    expect(kept?.recent).toEqual({ a: 1, b: 2 });
    expect(kept?.events).toMatchObject([
      { id: "a", status: "active", points: { amount: 40 }, venue: { en: "Old Town" } },
      { id: "b", status: "pending", waitlisted: true, points: null },
    ]);
  });

  it("are none on a phone that opened none, which is not an empty list", async () => {
    await expect(keptMyEvents(phoneWith())).resolves.toBeNull();
    await expect(keptMyEvents(phoneWith({ [RECENT_KEY]: { a: 1 } }))).resolves.toBeNull();
  });
});

describe("loadInvitations", () => {
  it("returns null when the invitations cannot be read", async () => {
    await expect(loadInvitations(sessionAnswering({ kind: "network" }))).resolves.toBeNull();
    await expect(loadInvitations(sessionAnswering({ kind: "signed_out" }))).resolves.toBeNull();
  });
});
