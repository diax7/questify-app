import { MESSAGES, createTranslator } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { readActivity, type ActivityEntry } from "#src/event/activity-api.ts";
import {
  daysOf,
  historyArt,
  historyWords,
  movedBy,
  signed,
  tells,
  waits,
  withFirst,
  withNext,
} from "#src/souk/history.ts";

const NAME = { en: "Find the lantern", ar: "ابحث عن الفانوس" };
const LINE = {
  id: "9",
  at: "2030-01-01T18:30:00Z",
  kind: "quest",
  scoreDelta: 30,
  balanceDelta: 30,
  title: NAME,
  reason: { type: "quest", questId: "lantern", title: NAME },
};
/** One line as the app reads it from the server's answer. */
const line = (fields: object = {}): ActivityEntry =>
  readActivity({ entries: [{ ...LINE, ...fields }], nextCursor: null })!.entries[0]!;
const about = (kind: string, fields: object = {}) =>
  line({ kind, reason: { type: kind }, ...fields });
const page = (ids: readonly string[], nextCursor: string | null = null) => ({
  entries: ids.map((id) => line(id.startsWith("pending") ? { id, points: 30 } : { id })),
  nextCursor,
});
const idsOf = ({ entries }: Readonly<{ entries: readonly ActivityEntry[] }>) =>
  entries.map(({ id }) => id);

const translate = createTranslator(MESSAGES);
const words = (entry: ActivityEntry, language: "en" | "ar" = "en") =>
  historyWords(entry, (key, params) => translate(key, language, params), language);
const art = (entry: ActivityEntry, type?: string) => historyArt(entry, () => type, "coin-date");

describe("a line of the points history", () => {
  it("says what it was for, in either language (FR-410)", () => {
    expect(words(line())).toEqual({ title: "Find the lantern", about: null });
    expect(words(line(), "ar")).toEqual({ title: "ابحث عن الفانوس", about: null });
    const tote = { title: { en: "Tote bag", ar: "حقيبة" } };
    expect(words(about("redeem", tote)).title).toBe("Reserved: Tote bag");
    expect(words(about("redeem_return", tote), "ar").title).toBe("استرداد: حقيبة");
    expect(words(about("session", { title: { en: "Opening", ar: null } }), "ar").title).toBe(
      "Opening",
    );
  });

  it("says which prize the desk gave out, with its picture and no amount", () => {
    const pin = { en: "Brass pin", ar: "دبوس" };
    const given = about("handover", { title: pin, scoreDelta: 0, balanceDelta: 0 });
    expect(words(given)).toEqual({ title: "Collected: Brass pin", about: null });
    expect(words(given, "ar").title).toBe("استلام: دبوس");
    expect(art(given)).toBe("reward-pin");
    expect(movedBy(given)).toBeNull();
    expect(tells(given)).toBe(true);
    // Without the prize's name it still says what happened.
    const nameless = about("handover", { title: null, scoreDelta: 0, balanceDelta: 0 });
    expect(words(nameless).title).toBe("Picked up");
    expect(art(nameless)).toBe("place-prizes");
  });

  it("names its quest or its goal under words of its own", () => {
    expect(words(line({ kind: "first_bonus", bonusSlots: 10 }))).toEqual({
      title: "First-10 bonus",
      about: "Find the lantern",
    });
    expect(words(line({ kind: "removal", scoreDelta: -30, balanceDelta: -30 }))).toEqual({
      title: "Points removed",
      about: "Find the lantern",
    });
    expect(words(about("streak", { title: null, streakDays: 3 }))).toEqual({
      title: "Streak bonus, day 3",
      about: null,
    });
    expect(words(about("bonus", { title: { en: "Coffee corner", ar: "ركن القهوة" } }))).toEqual({
      title: "Coffee corner",
      about: "All done",
    });
  });

  it("is a balance change when nobody says more, and keeps the name it has", () => {
    expect(words(about("redeem", { title: null }))).toEqual({
      title: "Balance change",
      about: null,
    });
    expect(words(about("something-new"))).toEqual({
      title: "Balance change",
      about: "Find the lantern",
    });
  });

  it("has the picture of its quest, its prize or its kind, and the event's coin otherwise", () => {
    expect(art(line(), "quiz")).toBe("quest-quiz");
    expect(art(line({ kind: "first_bonus", bonusSlots: 10 }), "vote")).toBe("quest-vote");
    expect(art(line())).toBe("backpack");
    expect(art(line({ kind: "pending", points: 30 }), "quiz")).toBe("hourglass");
    expect(art(about("redeem", { title: { en: "Brass pin", ar: "دبوس" } }))).toBe("reward-pin");
    expect(art(about("streak", { title: null }))).toBe("flame");
    expect(art(about("adjust", { title: null }))).toBe("coin-date");
  });
});

describe("what a line moved", () => {
  it("is the balance, with the coin beside it, and says apart what the ranking lost", () => {
    expect(movedBy(line())).toEqual({ amount: 30, spendable: true, ranked: null });
    // Reserving leaves the place in the ranking alone.
    expect(movedBy(about("redeem", { scoreDelta: 0, balanceDelta: -40 }))).toEqual({
      amount: -40,
      spendable: true,
      ranked: null,
    });
    // A removal takes no more than there is: the balance may have been spent already.
    expect(movedBy(line({ kind: "removal", scoreDelta: -50, balanceDelta: -20 }))).toEqual({
      amount: -20,
      spendable: true,
      ranked: -50,
    });
    expect(movedBy(line({ kind: "removal", scoreDelta: -50, balanceDelta: 0 }))).toEqual({
      amount: -50,
      spendable: false,
      ranked: null,
    });
  });

  it("is nothing yet while the answer waits for review (FR-409)", () => {
    const held = line({ kind: "pending", scoreDelta: 0, balanceDelta: 0, points: 150 });
    expect(waits(held)).toBe(true);
    expect(waits(line())).toBe(false);
    expect(movedBy(held)).toEqual({ amount: 150, spendable: false, ranked: null });
  });

  it("is no line of the record when it is nothing: no kind but a handover tells anything then", () => {
    expect(tells(line({ scoreDelta: 0, balanceDelta: 0 }))).toBe(false);
    expect(tells(about("something-new", { scoreDelta: 0, balanceDelta: 0 }))).toBe(false);
    expect(tells(line())).toBe(true);
    expect(tells(line({ scoreDelta: 5, balanceDelta: 0 }))).toBe(true);
    expect(tells(line({ scoreDelta: 0, balanceDelta: 0, points: 150 }))).toBe(true);
  });

  it("keeps its sign before the number in Arabic too, with Western digits", () => {
    expect(signed(1500, "ar")).toBe("\u200E+1,500");
    expect(signed(-40, "ar")).toBe("\u200E-40");
    expect(signed(0, "en")).toBe("\u200E0");
  });
});

describe("the pages of the history", () => {
  it("grow downwards", () => {
    const two = withNext(page(["9", "8"], "8"), "8", page(["7", "6"], "6"));
    expect(idsOf(two)).toEqual(["9", "8", "7", "6"]);
    expect(two.nextCursor).toBe("6");
  });

  it("drop a page that no longer fits their end", () => {
    const now = page(["12", "11"], "11");
    expect(withNext(now, "8", page(["7", "6"]))).toBe(now);
  });

  it("stay when the first one is read again and they still meet", () => {
    const long = { ...page(["pending-a", "9", "8", "7", "6"]), nextCursor: "6" };
    const again = withFirst(long, page(["pending-b", "10", "9"], "9"));
    // The answer in review is settled now, and another one waits.
    expect(idsOf(again)).toEqual(["pending-b", "10", "9", "8", "7", "6"]);
    expect(again.nextCursor).toBe("6");
  });

  it("begin again when too much has happened since, or when nothing lies below the first", () => {
    const newest = page(["30", "29"], "29");
    expect(withFirst(page(["9", "8"], "8"), newest)).toBe(newest);
    const same = page(["9", "8"], null);
    expect(withFirst(page(["9", "8"], "8"), same)).toBe(same);
    expect(withFirst(null, same)).toBe(same);
  });

  it("stand under the day they happened on in the event's zone", () => {
    const entries = [
      line({ id: "3", at: "2030-01-01T21:30:00Z" }),
      line({ id: "2", at: "2030-01-01T20:59:00Z" }),
      line({ id: "1", at: "2030-01-01T08:00:00Z" }),
    ];
    const days = daysOf(entries, "Asia/Riyadh");
    expect(days.map(({ day }) => day)).toEqual(["2030-01-02", "2030-01-01"]);
    expect(days.map((day) => idsOf(day))).toEqual([["3"], ["2", "1"]]);
  });
});
