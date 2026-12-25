import { MESSAGES, createTranslator, type Language, type MessageKey } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { deskInfoOf, type DeskItem, type Found, type ItemAction } from "#src/operator/desk.ts";
import {
  controlsOf,
  dueNow,
  itemFacts,
  pendingCount,
  readAgain,
  receiptOf,
  stateLines,
  type Done,
} from "#src/operator/item-row.ts";

const translate = createTranslator(MESSAGES);
const tIn =
  (language: Language) => (key: MessageKey, params?: Readonly<Record<string, string | number>>) =>
    translate(key, language, params);
const t = tIn("en");

const item = (fields: Partial<DeskItem> = {}): DeskItem => ({
  id: "i1",
  kind: "item",
  name: { ar: "قميص", en: "T-shirt" },
  photo: null,
  reservedUntil: null,
  ready: false,
  offered: false,
  offerUntil: null,
  rank: null,
  questReward: false,
  ...fields,
});

it("keeps a lapsed offer pending but excludes confirmed, cancelled and ended reservations", () => {
  const rows = ["first", "second", "third", "fourth", "last"].map((id) => ({ id }));
  const done = { first: "handed_over", second: "cancelled", third: "ended", fourth: "lapsed" };
  expect(pendingCount(rows, {})).toBe(5);
  expect(pendingCount(rows, done as Record<string, Done>)).toBe(2);
});

const found = (...items: DeskItem[]): Found => ({
  kind: "found",
  player: { username: "sara", avatar: "", fullName: null },
  active: true,
  hold: null,
  items,
});
const ids = ({ items }: Found) => items.map(({ id }) => id);
const NOTHING_DONE = { done: {}, unsure: [] };

const due = (...args: Parameters<typeof dueNow>) => dueNow(...args).map(({ id }) => id);

describe("dueNow", () => {
  const desk = deskInfoOf({ state: "open", confirm: "collect_first" })!;
  const [cap, mug] = [item({ id: "cap", ready: true }), item({ id: "mug" })];

  it("is what the player has collected in their app, and what they still have to", () => {
    expect(due(found(cap, mug), {}, desk, 0)).toEqual(["cap", "mug"]);
  });

  it("is not what this desk has finished; a lapsed offer can be made again", () => {
    expect(due(found(cap, mug), { cap: "handed_over", mug: "lapsed" }, desk, 0)).toEqual(["mug"]);
    expect(due(found(cap, mug), { cap: "cancelled", mug: "ended" }, desk, 0)).toEqual([]);
  });

  it("is nothing for a player on hold, for one who left, and at a desk that is shut", () => {
    const player = found(cap);
    expect(due({ ...player, hold: "held" }, {}, desk, 0)).toEqual([]);
    expect(due({ ...player, hold: "paused" }, {}, desk, 0)).toEqual([]);
    expect(due({ ...player, active: false }, {}, desk, 0)).toEqual([]);
    expect(due(player, {}, { ...desk, state: "closed" }, 0)).toEqual([]);
  });
});

describe("readAgain", () => {
  const [cap, mug, pin] = [item({ id: "cap" }), item({ id: "mug" }), item({ id: "pin" })];

  it("takes the server's news of a prize and leaves it where the thumb knows it", () => {
    const now = readAgain(found(cap, mug), found({ ...mug, ready: true }, cap), NOTHING_DONE);
    expect(ids(now)).toEqual(["cap", "mug"]);
    expect(now.items[1]?.ready).toBe(true);
  });

  it("puts what the player reserved meanwhile at the end", () => {
    const now = readAgain(found(cap, mug), found(pin, mug, cap), NOTHING_DONE);
    expect(ids(now)).toEqual(["cap", "mug", "pin"]);
  });

  it("lets go of what is gone, but keeps the receipt of what this desk finished", () => {
    const done = { cap: "handed_over", mug: "cancelled", pin: "lapsed" } as const;
    expect(ids(readAgain(found(cap, mug, pin), found(), { done, unsure: [] }))).toEqual([
      "cap",
      "mug",
    ]);
  });

  it("does not let a prize just vanish after a tap that got no answer", () => {
    const unsure = { done: {}, unsure: ["mug"] };
    expect(ids(readAgain(found(cap, mug), found(), unsure))).toEqual(["mug"]);
    const listed = readAgain(found(cap, mug), found({ ...mug, ready: true }), unsure);
    expect(listed.items.map(({ id, ready }) => [id, ready])).toEqual([["mug", true]]);
  });

  it("keeps the photo that is on the page, though every read brings a new link to it", () => {
    const [first, second] = ["1", "2"].map((n) => ({
      url: `https://s3.test/${n}`,
      until: "later",
    }));
    const photo = (one = first) => item({ id: "cap", photo: one ?? null });
    expect(readAgain(found(photo()), found(photo(second)), NOTHING_DONE).items[0]?.photo).toBe(
      first,
    );
    expect(readAgain(found(cap), found(photo(second)), NOTHING_DONE).items[0]?.photo).toBe(second);
  });

  it("takes a hold that came meanwhile", () => {
    const held = { ...found(cap), hold: "held" } as const;
    expect(readAgain(found(cap), held, NOTHING_DONE).hold).toBe("held");
  });
});

describe("itemFacts", () => {
  it("has nothing to say of a plain prize", () => {
    expect(itemFacts(t, "en", item())).toBe("");
  });

  it("names a rank prize, a quest's reward and an experience, with Western digits", () => {
    const facts = itemFacts(
      tIn("ar"),
      "ar",
      item({ rank: 3, questReward: true, kind: "experience" }),
    );
    expect(facts.split(" · ")).toEqual([
      tIn("ar")("win.rankPrize", { rank: "3" }),
      tIn("ar")("win.questReward"),
      tIn("ar")("operator.desk.experience"),
    ]);
    expect(facts).not.toMatch(/[٠-٩]/);
  });
});

describe("receiptOf", () => {
  it.each<[Done | undefined, MessageKey | null]>([
    ["handed_over", "operator.desk.done"],
    ["cancelled", "operator.desk.cancelled"],
    ["ended", "operator.desk.ended"],
    ["lapsed", null],
    [undefined, null],
  ])("%s", (done, receipt) => {
    expect(receiptOf(item(), done)).toBe(receipt);
  });

  it("confirms an experience in its own words", () => {
    expect(receiptOf(item({ kind: "experience" }), "handed_over")).toBe(
      "operator.desk.doneExperience",
    );
  });
});

const lines = (action: ItemAction, more: Partial<Parameters<typeof stateLines>[1]> = {}) =>
  stateLines(t, { action, done: undefined, player: "sara", minutes: null, ...more });

describe("stateLines", () => {
  it("says who a row waits for, and the pickup time that is left", () => {
    const asked = lines("not_ready", { minutes: 7 });
    expect(asked.map(({ key }) => key)).toEqual(["pickupLeft", "notReady"]);
    expect(asked[0]?.text).toContain("7");
    expect(asked[1]?.text).toContain("sara");
    const [waiting] = lines("waiting");
    expect(waiting?.text).toContain("sara");
    expect(waiting?.props).toEqual({ accessibilityLiveRegion: "polite" });
  });

  it("says that an offer was not taken, and calls a hold out", () => {
    expect(lines("offer", { done: "lapsed" }).map(({ key }) => key)).toEqual(["notAccepted"]);
    expect(lines("held")[0]?.props).toEqual({ accessibilityRole: "alert" });
  });

  it("is silent once a row is closed", () => {
    for (const done of ["handed_over", "cancelled", "ended"] as const) {
      expect(lines("not_ready", { done, minutes: 5 })).toEqual([]);
    }
  });
});

describe("controlsOf", () => {
  it.each<[string, DeskItem, ItemAction, Done | undefined, string | null, boolean]>([
    ["hand over", item(), "hand_over", undefined, "operator.desk.handOver", true],
    ["an offer", item(), "offer", undefined, "operator.desk.handOver", true],
    [
      "an experience is confirmed",
      item({ kind: "experience" }),
      "hand_over",
      undefined,
      "operator.confirm",
      true,
    ],
    ["a held row can only be cancelled", item(), "held", undefined, null, true],
    ["a blocked row has no buttons", item(), "blocked", undefined, null, false],
    ["a lapsed offer offers again", item(), "offer", "lapsed", "operator.desk.handOver", true],
    ["a handed-over row has none", item(), "hand_over", "handed_over", null, false],
    ["a cancelled row has none", item(), "offer", "cancelled", null, false],
    ["an ended row has none", item(), "offer", "ended", null, false],
  ])("%s", (_name, entry, action, done, handOver, cancel) => {
    expect(controlsOf(entry, action, done)).toEqual({ handOver, cancel });
  });
});
