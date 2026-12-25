import type { PreviewTeam } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { draftOf, typedOf } from "#src/lib/reward-form.ts";
import { withReward, type OnPhone } from "#src/lib/reward-phone.ts";

const SAVED = {
  id: "r1",
  kind: "item",
  name: { ar: null, en: "Pin" },
  description: { ar: null, en: null },
  price: 40,
  stockLeft: 5,
  perPlayerLimit: null,
  opensAt: null,
  closesAt: null,
  section: null,
  tags: { new: false, limited: false },
};
const TEAM = { rewards: [SAVED, { ...SAVED, id: "r2" }] } as unknown as PreviewTeam;
const draft = draftOf({ ...typedOf(null, "Asia/Riyadh"), nameEn: "Scarf", price: "120" });
const about: OnPhone = {
  id: null,
  draft,
  unitsOut: 0,
  stockLeft: null,
  name: { ar: "جائزة جديدة", en: "New reward" },
  zone: "Asia/Riyadh",
};

describe("a reward on the live phone while it is typed", () => {
  it("is the first on the shelf while it is new", () => {
    const { rewards } = withReward(TEAM, about);
    expect(rewards).toHaveLength(3);
    expect(rewards[0]).toMatchObject({
      name: { ar: null, en: "Scarf" },
      price: 120,
      stockLeft: 10,
    });
  });

  it("stands in its own place when it is changed, with what is out taken off its number", () => {
    const { rewards } = withReward(TEAM, { ...about, id: "r2", unitsOut: 4 });
    expect(rewards.map(({ id }) => id)).toEqual(["r1", "r2"]);
    expect(rewards[1]).toMatchObject({ name: { en: "Scarf" }, stockLeft: 6 });
  });

  it("has a name before one is typed", () => {
    const [first] = withReward(TEAM, { ...about, draft: { ...draft, nameEn: " " } }).rewards;
    expect(first?.name).toEqual(about.name);
  });

  it("shows nothing impossible while a number is half typed", () => {
    const [first] = withReward(TEAM, {
      ...about,
      draft: { ...draft, price: Number.NaN, stock: Number.NaN, perPlayerLimit: "x" },
    }).rewards;
    expect(first).toMatchObject({ price: 0, stockLeft: 0, perPlayerLimit: 0 });
  });

  it("is not sold out while a digital one has no codes yet", () => {
    const digital = { ...about, draft: { ...draft, kind: "digital" as const } };
    expect(withReward(TEAM, digital).rewards[0]?.stockLeft).toBe(1);
    expect(withReward(TEAM, { ...digital, stockLeft: 28 }).rewards[0]?.stockLeft).toBe(28);
  });

  it("opens and closes on the event's clock", () => {
    const [first] = withReward(TEAM, {
      ...about,
      draft: { ...draft, opensAt: "2030-01-01T10:00", closesAt: "" },
    }).rewards;
    expect(first).toMatchObject({ opensAt: "2030-01-01T07:00:00.000Z", closesAt: null });
  });

  it("has no opening while the year of one is typed again", () => {
    for (const year of ["0002", "0020", "0203"]) {
      const opensAt = `${year}-01-01T10:00`;
      const [first] = withReward(TEAM, { ...about, draft: { ...draft, opensAt } }).rewards;
      expect(first?.opensAt, opensAt).toBeNull();
    }
  });
});
