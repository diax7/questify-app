import { describe, expect, it } from "vitest";
import type { AdminQuest, Language } from "@questify/shared";
import {
  campaignDraftOf,
  newQuestDraft,
  questDraftOf,
  type Campaign,
  type QuestDraft,
} from "#src/lib/console-questify.ts";
import type { Becoming } from "#src/lib/console-becoming.ts";
import {
  campaignAction,
  campaignBecoming,
  finishedIn,
  publishing,
  questAction,
  questBecoming,
  questPhaseOf,
} from "#src/lib/questify-becoming.ts";

const NOW = Date.parse("2026-12-25T09:00:00Z");
const STAMP = "2026-12-01T09:00:00+00:00";

const quest = (part: Partial<AdminQuest> = {}): AdminQuest => ({
  id: "6f1c7a0e-0000-4000-8000-000000000002",
  campaignId: null,
  metric: "events",
  target: 6,
  title: { ar: "شارك في 6 فعاليات", en: "Attend 6 events" },
  xp: 300,
  position: 1,
  status: "active",
  createdAt: STAMP,
  updatedAt: STAMP,
  ...part,
});
const draftOne = quest({ status: "draft", title: { ar: "زُر 5 حدائق", en: "Visit 5 gardens" } });

const campaign = (
  status: Campaign["status"],
  startsAt: string,
  quests: readonly AdminQuest[] = [],
): Campaign => ({
  id: "6f1c7a0e-0000-4000-8000-000000000001",
  name: { ar: "موسم الحدائق", en: "Season of gardens" },
  startsAt,
  endsAt: "2027-04-23T01:00:00+00:00",
  status,
  createdAt: STAMP,
  updatedAt: STAMP,
  quests: [...quests],
});
const MARCH = "2027-03-04T01:00:00+00:00";
const DRAFT = campaign("draft", MARCH);
const NEXT = campaign("published", MARCH);
const RUNNING = campaign("published", "2026-12-03T01:00:00+00:00");

const plain = (text: string | undefined) => text?.replaceAll(/[\u2068\u2069]/g, "");

/** Each change in one line, as a person reads it: "Place in the list · 1 → 2 | Every player, from now on". */
const said = (changes: readonly Becoming[]): readonly string[] =>
  changes.map(({ what, steps, reach }) => {
    const all = steps.map(({ from, to }) => (from === undefined ? to : `${from} → ${to}`));
    const line = `${what === undefined ? "" : `${what} · `}${all.join(", ")}`;
    return `${line} | ${plain(reach)}`;
  });

const told = (part: Partial<AdminQuest>, home: Campaign | null = null, language: Language = "en") =>
  finishedIn(quest(part), { campaign: home, now: NOW }, language);

/** What stands over the button that publishes a campaign with these quests. */
const goes = (quests: readonly AdminQuest[], language: Language = "en") => {
  const says = publishing(campaign("draft", MARCH, quests), language);
  return [plain(says.goes), plain(says.held)];
};
const many = (count: number) => Array.from({ length: count }, () => quest());

const saves = (was: AdminQuest, part: Partial<QuestDraft>, home: Campaign | null = null) =>
  said(questBecoming(was, { ...questDraftOf(was), ...part }, { campaign: home, now: NOW }, "en"));

const fresh = (inCampaign: boolean, part: Partial<QuestDraft> = {}): QuestDraft => ({
  ...newQuestDraft([], inCampaign),
  titleEn: "Dance",
  ...part,
});
const makes = (draft: QuestDraft, home: Campaign | null) =>
  said(questBecoming(null, draft, { campaign: home, now: NOW }, "en"));

const button = (one: AdminQuest | null, home: Campaign | null, part: Partial<QuestDraft> = {}) =>
  questAction({ ...(one === null ? fresh(false) : questDraftOf(one)), ...part }, one, {
    campaign: home,
    now: NOW,
  });

const savesCampaign = (home: Campaign, part: Partial<ReturnType<typeof campaignDraftOf>>) =>
  said(campaignBecoming(home, { ...campaignDraftOf(home), ...part }, NOW, "en"));

describe("where a quest stands for players", () => {
  it("is where its campaign stands, unless it is a draft or retired itself", () => {
    const phases = [null, DRAFT, NEXT, RUNNING].map((home) =>
      questPhaseOf(quest(), { campaign: home, now: NOW }),
    );
    expect(phases).toEqual(["running", "draft", "upcoming", "running"]);
    expect(questPhaseOf(draftOne, { campaign: RUNNING, now: NOW })).toBe("draft");
    expect(questPhaseOf(quest({ status: "retired" }), { campaign: null, now: NOW })).toBe(
      "retired",
    );
  });
});

describe("how many players finished a quest", () => {
  it("is a number, 0 among them", () => {
    expect(told({ finished: 1204 })).toBe("Done: 1,204");
    expect(told({ finished: 1204 }, null, "ar")).toBe("المنجزون: 1,204");
    expect(told({ finished: 0 }, RUNNING)).toBe("Done: 0");
    expect(told({ finished: 7, status: "retired" })).toBe("Done: 7");
  });

  it("is not told while the server could not count it, or before anybody could play it", () => {
    expect(told({})).toBeUndefined();
    expect(told({ finished: 0, status: "draft" })).toBeUndefined();
    expect(told({ finished: 0 }, NEXT)).toBeUndefined();
    expect(told({ finished: 0 }, DRAFT)).toBeUndefined();
  });
});

describe("what publishing a campaign does", () => {
  it("counts the quests players get, from the start in Saudi time", () => {
    expect([1, 2, 3, 11].map((count) => goes(many(count), "ar")[0])).toEqual([
      "مهمة واحدة تبدأ في 4 مارس 2027 04:00",
      "مهمتان تبدآن في 4 مارس 2027 04:00",
      "3 مهام تبدأ في 4 مارس 2027 04:00",
      "11 مهمة تبدأ في 4 مارس 2027 04:00",
    ]);
    expect([1, 2, 11].map((count) => goes(many(count))[0])).toEqual([
      "1 quest from 4 Mar 2027 04:00",
      "2 quests from 4 Mar 2027 04:00",
      "11 quests from 4 Mar 2027 04:00",
    ]);
    expect(goes([])).toEqual(["No quests yet", undefined]);
  });

  it("names the drafts that stay behind, and nothing that was retired", () => {
    expect(goes([quest(), draftOne, quest({ status: "retired" })])).toEqual([
      "1 quest from 4 Mar 2027 04:00",
      "Not included: Visit 5 gardens",
    ]);
    expect(goes([draftOne, draftOne], "ar")).toEqual([
      "لا مهام بعد",
      "لا تشمل: زُر 5 حدائق، زُر 5 حدائق",
    ]);
  });
});

describe("what saving a quest does", () => {
  it("says nothing while nothing changed, or while a number is not one yet", () => {
    expect(saves(quest(), {})).toEqual([]);
    expect(saves(quest(), { xp: "", position: "x", titleAr: "", titleEn: " " })).toEqual([]);
  });

  it("reaches every player at once where the quest is live, and leaves what was paid", () => {
    expect(saves(quest(), { titleEn: "Join 6 events", xp: "400", position: "2" })).toEqual([
      "Attend 6 events → Join 6 events | Every player, from now on",
      "Place in the list · 1 → 2 | Every player, from now on",
      "+300\u00a0XP → +400\u00a0XP | From now on; what was paid stays",
    ]);
  });

  it("reaches them from the start of a campaign that is only scheduled", () => {
    expect(saves(quest(), { xp: "400" }, NEXT)).toEqual([
      "+300\u00a0XP → +400\u00a0XP | Every player, from 4 Mar 04:00",
    ]);
  });

  it("reaches nobody yet while the quest or its campaign is a draft", () => {
    const hidden = "Players don't see it yet";
    expect(saves(draftOne, { target: "8" })).toEqual([`Events: 6 → Events: 8 | ${hidden}`]);
    expect(saves(quest(), { metric: "cities", target: "4" }, DRAFT)).toEqual([
      `Events: 6 → Cities: 4 | ${hidden}`,
    ]);
    expect(saves(draftOne, { status: "active" }, DRAFT)).toEqual([
      `Draft → Published with the campaign | ${hidden}`,
    ]);
  });

  it("says that a draft goes live, now or at the start", () => {
    expect(saves(draftOne, { status: "active" })).toEqual([
      "Draft → Live | Every player, from now on",
    ]);
    expect(saves(draftOne, { status: "active" }, NEXT)).toEqual([
      "Draft → Scheduled | Every player, from 4 Mar 04:00",
    ]);
  });

  it("names a new one and whom it reaches", () => {
    expect(makes(fresh(false), null)).toEqual(["Dance | Players don't see it yet"]);
    expect(makes(fresh(true), DRAFT)).toEqual(["Dance | Players don't see it yet"]);
    expect(makes(fresh(true), NEXT)).toEqual(["Dance | Every player, from 4 Mar 04:00"]);
    expect(makes(fresh(false, { titleEn: "" }), null)).toEqual([]);
  });

  it("has a button that says when players have the quest already", () => {
    expect(button(null, null)).toBe("hq.questify.saveDraft");
    expect(button(draftOne, RUNNING)).toBe("hq.questify.saveDraft");
    expect(button(quest(), DRAFT)).toBe("hq.questify.saveDraft");
    expect(button(quest(), null)).toBe("hq.questify.quest.update");
    expect(button(quest(), NEXT)).toBe("hq.questify.quest.updateNext");
    expect(button(draftOne, RUNNING, { status: "active" })).toBe("hq.questify.live.go");
  });
});

describe("what saving a campaign does", () => {
  it("tells its name, its start and its end, and from when players see that", () => {
    expect(savesCampaign(RUNNING, {})).toEqual([]);
    expect(savesCampaign(RUNNING, { nameEn: "Gardens", endsAt: "2027-05-01T04:00" })).toEqual([
      "Season of gardens → Gardens | Every player, from now on",
      "Ends · 23 Apr 2027 04:00 → 1 May 2027 04:00 | Every player, from now on",
    ]);
    expect(savesCampaign(NEXT, { startsAt: "2027-03-06T18:30" })).toEqual([
      "Starts · 4 Mar 2027 04:00 → 6 Mar 2027 18:30 | Every player, from 6 Mar 18:30",
    ]);
    expect(savesCampaign(DRAFT, { nameEn: "Gardens", startsAt: "" })).toEqual([
      "Season of gardens → Gardens | Players don't see it yet",
    ]);
  });

  it("names a new one, which nobody sees before it is published", () => {
    const draft = { nameAr: "", nameEn: "Gardens", startsAt: "", endsAt: "" };
    expect(said(campaignBecoming(null, draft, NOW, "en"))).toEqual([
      "Gardens | Players don't see it yet",
    ]);
  });

  it("has a button that says when players have it already", () => {
    expect([null, DRAFT, NEXT, RUNNING].map((home) => campaignAction(home, NOW))).toEqual([
      "hq.questify.saveDraft",
      "hq.questify.saveDraft",
      "hq.questify.campaign.updateNext",
      "hq.questify.campaign.update",
    ]);
  });
});
