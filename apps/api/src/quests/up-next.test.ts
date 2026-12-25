import type { PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import { nextQuest, readHeldAnswers } from "#src/quests/up-next";

const at = (minute: number) => new Date(Date.UTC(2026, 10, 1, 12, minute));

type Stop = Parameters<typeof nextQuest>[0][number];
const stop = (id: string, fields: Partial<Stop> = {}): Stop => ({
  id,
  flash: null,
  meet: null,
  ...fields,
});
const flash = (id: string, minute: number) => stop(id, { flash: { closesAt: at(minute) } });
const meet = (id: string, today: number) => stop(id, { meet: { dailyCap: 3, today } });

/** The id the rule names for these open quests, a pin and the quests an answer holds. */
const next = (open: readonly Stop[], pin: string | null = null, held: readonly string[] = []) =>
  nextQuest(
    open,
    pin,
    held.map((questId) => ({ questId })),
  )?.id;

describe("nextQuest (ADR-845)", () => {
  it.each([
    [
      "the pinned quest, before a flash quest and the trail",
      [stop("a"), flash("f", 5), stop("p")],
      "p",
      [],
      "p",
    ],
    [
      "the flash quest that ends first, before the trail",
      [stop("a"), flash("late", 30), flash("soon", 5)],
      null,
      [],
      "soon",
    ],
    [
      "the first in the trail's order of two flash quests that end together",
      [flash("one", 5), flash("two", 5)],
      null,
      [],
      "one",
    ],
    [
      "the first in the trail's order, whatever the others pay",
      [stop("first"), stop("second")],
      null,
      [],
      "first",
    ],
    [
      "the next stop when the pin is not open to the player",
      [stop("a"), stop("b")],
      "closed",
      [],
      "a",
    ],
  ] as const)("names %s", (_what, open, pin, held, expected) => {
    expect(next(open, pin, held)).toBe(expected);
  });

  it("never names a quest an answer holds: not the pinned one, not a flash quest, not a stop", () => {
    const open = [stop("a"), flash("f", 5), stop("p"), stop("b")];
    expect(next(open, "p", ["p"])).toBe("f");
    expect(next(open, "p", ["p", "f"])).toBe("a");
    expect(next(open, "p", ["p", "f", "a"])).toBe("b");
    expect(next(open, "p", ["p", "f", "a", "b"])).toBeUndefined();
  });

  it("passes over a meet quest once the day's meetings are used up, even a pinned one", () => {
    expect(next([meet("m", 2), stop("a")])).toBe("m");
    expect(next([meet("m", 3), stop("a")])).toBe("a");
    expect(next([meet("m", 4), stop("a")], "m")).toBe("a");
    expect(next([meet("m", 3)], "m")).toBeUndefined();
  });

  it("names none when nothing is open", () => {
    expect(next([])).toBeUndefined();
    expect(next([], "p")).toBeUndefined();
  });

  it("answers the quest itself and leaves the list as it was", () => {
    const open = [flash("late", 30), flash("soon", 5)];
    expect(nextQuest(open, null, [])).toBe(open[1]);
    expect(open.map((quest) => quest.id)).toEqual(["late", "soon"]);
  });
});

describe("readHeldAnswers", () => {
  it("reads the player's answers of one event, with numbers as numbers", async () => {
    const asked: unknown[] = [];
    const client = {
      query: async (...call: unknown[]) => {
        asked.push(call);
        return {
          rows: [
            {
              submission_id: "41",
              quest_id: "q1",
              title_ar: "أرنا جناحك",
              title_en: null,
              sent_at: at(1),
              points: "300",
              waiting: true,
            },
          ],
        };
      },
    } as unknown as PoolClient;
    expect(await readHeldAnswers(client, "e1")).toEqual([
      {
        submissionId: "41",
        questId: "q1",
        title: { ar: "أرنا جناحك", en: null },
        sentAt: at(1),
        points: 300,
        waiting: true,
      },
    ]);
    expect(asked).toEqual([["SELECT * FROM own_held_answers($1)", ["e1"]]]);
  });
});
