import { describe, expect, it, vi } from "vitest";
import type { HeldPrize, HeldPrizes } from "#src/event/held-prizes.ts";
import type { Win } from "#src/event/home-api.ts";
import { deskTime, prizesWaiting, timeLeft } from "#src/event/waiting.ts";

// When a prize waits for the server's word is said beside the clock of the pickup pass, which needs a phone.
vi.mock("react-native", () => ({ AppState: {} }));
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({}) }));

const NOW = Date.parse("2027-03-04T12:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const name = (en: string) => ({ ar: null, en });

const aPrize = (id: string, fields: Partial<HeldPrize> = {}): HeldPrize => ({
  id,
  name: name(id),
  reservedUntil: at(30),
  collectUntil: null,
  source: "shop",
  ...fields,
});
const held = (...prizes: readonly HeldPrize[]): HeldPrizes => ({
  desk: {
    location: null,
    hours: null,
    state: "open",
    confirm: "collect_first",
    timeZone: "Asia/Riyadh",
    sells: false,
  },
  prizes,
});
const win: Win = {
  rank: 2,
  prize: { kind: "item", name: name("Tent for two") },
  redemptionId: "won",
  claimUntil: at(600),
};

describe("the prizes that wait", () => {
  it("puts the one won in the ranking first, with its place, and names it once", () => {
    const list = prizesWaiting(held(aPrize("cap"), aPrize("won", { source: "rank" })), win, NOW);
    expect(list.map((prize) => [prize.id, prize.rank])).toEqual([
      ["won", 2],
      ["cap", null],
    ]);
  });

  it("shows the win from Home's own answer while the desk's list has not been read or lacks it", () => {
    const won = { id: "won", rank: 2, reservedUntil: at(600), name: name("Tent for two") };
    expect(prizesWaiting(null, win, NOW)).toMatchObject([won]);
    expect(prizesWaiting(held(aPrize("cap")), win, NOW)).toMatchObject([won, { id: "cap" }]);
  });

  it("leaves out a prize whose time has passed, and is empty when nothing waits", () => {
    const list = held(
      aPrize("late", { reservedUntil: at(-1) }),
      aPrize("open", { reservedUntil: null }),
    );
    expect(prizesWaiting(list, null, NOW).map((prize) => prize.id)).toEqual(["open"]);
    expect(prizesWaiting(null, null, NOW)).toEqual([]);
  });
});

describe("the time left to collect", () => {
  it("counts minutes in the last hour and names the time before it", () => {
    expect(timeLeft({ reservedUntil: at(12.2) }, NOW)).toEqual({ kind: "minutes", minutes: 13 });
    expect(timeLeft({ reservedUntil: at(60) }, NOW)).toEqual({ kind: "minutes", minutes: 60 });
    expect(timeLeft({ reservedUntil: at(61) }, NOW)).toEqual({ kind: "until" });
    expect(timeLeft({ reservedUntil: null }, NOW)).toBeNull();
  });
});

describe("the prize desk's hours", () => {
  const today = { opensAt: at(-60), closesAt: at(120) };
  const tomorrow = { opensAt: at(1200), closesAt: at(1500) };

  it("says until when it is open, and nothing more for a desk without hours", () => {
    expect(deskTime({ state: "open", hours: [tomorrow, today] }, NOW)).toEqual({
      kind: "until",
      at: at(120),
    });
    expect(deskTime({ state: "open", hours: null }, NOW)).toEqual({ kind: "open" });
    // Open on the server's word while the phone's clock says its hours have not begun.
    expect(deskTime({ state: "open", hours: [tomorrow] }, NOW)).toEqual({ kind: "open" });
  });

  it("says when it opens next, also when its hours have just begun by the phone's clock", () => {
    expect(deskTime({ state: "closed", hours: [today, tomorrow] }, NOW)).toEqual({
      kind: "opens",
      at: at(1200),
    });
  });

  it("is closed once no hours are ahead or the event's desk has finished", () => {
    const past = { opensAt: at(-300), closesAt: at(-200) };
    expect(deskTime({ state: "closed", hours: [past] }, NOW)).toEqual({ kind: "closed" });
    expect(deskTime({ state: "finished", hours: [tomorrow] }, NOW)).toEqual({ kind: "closed" });
  });
});
