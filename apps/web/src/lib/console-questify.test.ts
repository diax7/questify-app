import { describe, expect, it } from "vitest";
import { MESSAGES, type AdminCampaign, type AdminQuest } from "@questify/shared";
import {
  BLANK_CAMPAIGN,
  BLANK_QUEST,
  METRIC_ART,
  campaignBodyOf,
  campaignDraftOf,
  campaignIn,
  currentOf,
  goalOf,
  goesLive,
  isFixed,
  metricKey,
  metricsFor,
  newQuestDraft,
  newQuestIn,
  openedBy,
  pastOf,
  phaseOf,
  questBodyOf,
  questDraftOf,
  questIn,
  questPatchOf,
  readAdminQuestify,
  refusalOf,
  saudiStamp,
  secondInterestsQuest,
  standingIn,
  takesQuests,
  targetFixed,
  withMetric,
} from "#src/lib/console-questify.ts";

const CAMPAIGN_ID = "6f1c7a0e-0000-4000-8000-000000000001";
const QUEST_ID = "6f1c7a0e-0000-4000-8000-000000000002";
const OTHER_ID = "6f1c7a0e-0000-4000-8000-000000000009";
const campaignDraft = {
  nameAr: "موسم الشتاء",
  nameEn: "Winter season",
  startsAt: "2026-12-01T09:00",
  endsAt: "2026-12-31T21:30",
};
const questDraft = {
  ...BLANK_QUEST,
  titleAr: "شارك في 3 فعاليات",
  titleEn: "Attend 3 events",
  target: "3",
  xp: "300",
};

describe("campaignBodyOf", () => {
  it("sends the window in Saudi time with its +03:00 offset", () => {
    expect(campaignBodyOf(campaignDraft)).toEqual({
      ok: true,
      body: {
        name: { ar: "موسم الشتاء", en: "Winter season" },
        startsAt: "2026-12-01T09:00:00+03:00",
        endsAt: "2026-12-31T21:30:00+03:00",
      },
    });
  });

  it.each([
    ["an Arabic name past 80 characters", { nameAr: "ا".repeat(81) }, "ar"],
    ["a name past 80 characters", { nameEn: "x".repeat(81) }, "en"],
    ["a name with a direction-override character", { nameEn: "Win‮ter" }, "en"],
    ["no start", { startsAt: "" }, "startsAt"],
    ["no end", { endsAt: "" }, "endsAt"],
  ] as const)("refuses %s before sending", (_name, patch, field) => {
    expect(campaignBodyOf({ ...campaignDraft, ...patch })).toEqual({ ok: false, fields: [field] });
  });

  it("takes a name in one language for both", () => {
    const name = { ar: "Winter season", en: "Winter season" };
    expect(campaignBodyOf({ ...campaignDraft, nameAr: " " })).toMatchObject({
      ok: true,
      body: { name },
    });
  });

  it("refuses a window that ends when or before it starts", () => {
    expect(campaignBodyOf({ ...campaignDraft, endsAt: campaignDraft.startsAt })).toEqual({
      ok: false,
      fields: ["endsAt"],
    });
    expect(campaignBodyOf({ ...campaignDraft, endsAt: "2026-11-30T09:00" })).toEqual({
      ok: false,
      fields: ["endsAt"],
    });
  });

  it("names every field that is wrong, so all are marked at once", () => {
    expect(campaignBodyOf(BLANK_CAMPAIGN)).toEqual({
      ok: false,
      fields: ["ar", "en", "startsAt", "endsAt"],
    });
    expect(questBodyOf(BLANK_QUEST, null)).toEqual({
      ok: false,
      fields: ["target", "ar", "en", "xp"],
    });
  });

  it("trims names", () => {
    const checked = campaignBodyOf({ ...campaignDraft, nameEn: "  Winter  " });
    expect(checked.ok && checked.body.name.en).toBe("Winter");
  });
});

describe("campaignDraftOf", () => {
  const campaign: AdminCampaign = {
    id: CAMPAIGN_ID,
    name: { ar: "موسم", en: "Season" },
    startsAt: "2026-12-01T06:00:00.000Z",
    endsAt: "2026-12-31T18:30:00.000Z",
    status: "draft",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  };

  it("shows the instants as the Saudi wall clock", () => {
    expect(campaignDraftOf(campaign)).toEqual({
      nameAr: "موسم",
      nameEn: "Season",
      startsAt: "2026-12-01T09:00",
      endsAt: "2026-12-31T21:30",
    });
  });

  it("round-trips through the body the API takes", () => {
    const checked = campaignBodyOf(campaignDraftOf(campaign));
    expect(checked.ok && Date.parse(checked.body.startsAt)).toBe(Date.parse(campaign.startsAt));
    expect(checked.ok && Date.parse(checked.body.endsAt)).toBe(Date.parse(campaign.endsAt));
  });

  it("starts a new campaign empty", () => {
    expect(campaignBodyOf(BLANK_CAMPAIGN).ok).toBe(false);
  });
});

const quest = (status: AdminQuest["status"]): AdminQuest => ({
  id: QUEST_ID,
  campaignId: null,
  metric: "cities",
  target: 2,
  title: { ar: "العب في مدينتين", en: "Play in 2 cities" },
  xp: 300,
  position: 2,
  status,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
});

describe("questBodyOf and questPatchOf", () => {
  it("sends the numbers as numbers, with the campaign chosen for a new quest", () => {
    expect(questBodyOf(questDraft, CAMPAIGN_ID)).toEqual({
      ok: true,
      body: {
        metric: "events",
        target: 3,
        title: { ar: "شارك في 3 فعاليات", en: "Attend 3 events" },
        xp: 300,
        position: 1,
        status: "draft",
        campaignId: CAMPAIGN_ID,
      },
    });
    expect(questBodyOf(questDraft, null)).toMatchObject({ ok: true, body: { campaignId: null } });
  });

  it("leaves the campaign out of an edit, which can never move it", () => {
    const checked = questPatchOf({ ...questDraft, status: "active" });
    expect(checked.ok && Object.keys(checked.body).toSorted()).toEqual([
      "metric",
      "position",
      "status",
      "target",
      "title",
      "xp",
    ]);
  });

  it.each([
    ["a missing target", { target: "" }, "target"],
    ["a target of 0", { target: "0" }, "target"],
    ["a target past 1000", { target: "1001" }, "target"],
    ["a fractional target", { target: "2.5" }, "target"],
    ["no XP", { xp: "" }, "xp"],
    ["XP past 10000", { xp: "10001" }, "xp"],
    ["a position of 0", { position: "0" }, "position"],
    ["an Arabic title past 80 characters", { titleAr: "ا".repeat(81) }, "ar"],
    ["a title past 80 characters", { titleEn: "x".repeat(81) }, "en"],
  ] as const)("refuses %s before sending", (_name, patch, field) => {
    expect(questBodyOf({ ...questDraft, ...patch }, null)).toEqual({ ok: false, fields: [field] });
    expect(questPatchOf({ ...questDraft, ...patch })).toEqual({ ok: false, fields: [field] });
  });

  it("shows an active quest as active and a draft or retired one as a draft in the form", () => {
    expect(questDraftOf(quest("active"))).toMatchObject({ status: "active", target: "2" });
    expect(questDraftOf(quest("draft")).status).toBe("draft");
    expect(questDraftOf(quest("retired")).status).toBe("draft");
  });
});

const refused = (code: string, details: unknown) => ({ code, message: {}, details });
const fieldOf = (reason: string) => refusalOf(refused("questify_conflict", { reason }))?.field;

describe("refusalOf", () => {
  it.each([
    "retired",
    "start_passed",
    "started",
    "ends_earlier",
    "ended",
    "frozen",
    "too_many",
    "campaign_closed",
  ])("words the 409 questify_conflict reason %s", (reason) => {
    const key = refusalOf(refused("questify_conflict", { reason }))?.key;
    expect(key).toMatch(/^console\.questify\.conflict\./);
    expect(key).not.toBe("console.questify.conflict.other");
    expect(key && key in MESSAGES).toBe(true);
  });

  it("puts a refused time under its field", () => {
    expect(["start_passed", "ends_earlier", "frozen"].map(fieldOf)).toEqual([
      "startsAt",
      "endsAt",
      undefined,
    ]);
  });

  it("gives a reason it does not know the general conflict text", () => {
    const other = { key: "console.questify.conflict.other" };
    expect(refusalOf(refused("questify_conflict", { reason: "new_one" }))).toEqual(other);
    expect(refusalOf(refused("questify_conflict", {}))).toEqual(other);
  });

  it.each(["startsAt", "endsAt", "metric", "target", "xp", "position"])(
    "says a 422 about %s under that field",
    (field) => {
      expect(refusalOf(refused("invalid_questify", { field }))).toEqual({
        key: `console.questify.invalid.${field}`,
        field,
      });
    },
  );

  it.each([
    ["name", "label"],
    ["title", "label"],
    ["campaignId", "other"],
    ["status", "other"],
    [undefined, "other"],
  ])("has no field to mark for a 422 about %s", (field, says) => {
    expect(refusalOf(refused("invalid_questify", { field }))).toEqual({
      key: `console.questify.invalid.${says}`,
    });
  });

  it("leaves every other answer to the API's own message", () => {
    expect(refusalOf(refused("forbidden", {}))).toBeUndefined();
    expect(refusalOf(undefined)).toBeUndefined();
    expect(refusalOf("oops")).toBeUndefined();
  });

  it("has a message in both languages for every key it can answer", () => {
    for (const key of Object.keys(MESSAGES).filter((name) =>
      name.startsWith("console.questify."),
    )) {
      const text = MESSAGES[key as keyof typeof MESSAGES];
      expect(text.ar.length, key).toBeGreaterThan(0);
      expect(text.en.length, key).toBeGreaterThan(0);
    }
  });
});

describe("readAdminQuestify", () => {
  it("reads the page's answer and refuses anything else", () => {
    expect(readAdminQuestify({ alwaysOn: [], campaigns: [] })).toEqual({
      alwaysOn: [],
      campaigns: [],
    });
    expect(readAdminQuestify({ alwaysOn: [] })).toBeUndefined();
    expect(readAdminQuestify(undefined)).toBeUndefined();
  });
});

describe("saudiStamp", () => {
  it("shows an instant as the Saudi date and time with Western digits", () => {
    expect(saudiStamp("2026-12-01T06:00:00.000Z", "en")).toBe("1 Dec 2026 09:00");
    expect(saudiStamp("2026-12-01T06:00:00.000Z", "ar")).toMatch(/^1 .+ 2026 09:00$/);
  });

  it("moves to the next Saudi day after 21:00 UTC", () => {
    expect(saudiStamp("2026-12-01T21:30:00.000Z", "en")).toBe("2 Dec 2026 00:30");
  });
});

const interests = (id: string, status: AdminQuest["status"]): AdminQuest => ({
  ...quest(status),
  id,
  metric: "interests_set",
  target: 1,
});
const view = (alwaysOn: AdminQuest[]) => ({ alwaysOn, campaigns: [] });

describe("what a quest counts, as a row says it", () => {
  it("has a picture of its own", () => {
    expect(new Set(metricsFor(null).map((metric) => METRIC_ART[metric])).size).toBe(4);
  });

  it("is a name and a number, and only a name where a player does it or not", () => {
    expect(goalOf({ metric: "events", target: 6 }, "en")).toBe("Events: 6");
    expect(goalOf({ metric: "quests", target: 1000 }, "en")).toBe("Quests: 1,000");
    expect(goalOf({ metric: "cities", target: 3 }, "ar")).toBe("المدن: 3");
    expect(goalOf({ metric: "interests_set", target: 1 }, "en")).toBe("Interests chosen");
  });
});

describe('"set your interests" in the form (T-407c, ADR-320)', () => {
  it("names every metric in both languages", () => {
    for (const metric of metricsFor(null)) {
      const text = MESSAGES[metricKey(metric)];
      expect(text.ar.length, metric).toBeGreaterThan(0);
      expect(text.en.length, metric).toBeGreaterThan(0);
    }
    expect(metricKey("interests_set")).toBe("console.questify.metric.interestsSet");
  });

  it("offers it for an always-on quest only", () => {
    expect(metricsFor(null)).toEqual(["events", "cities", "quests", "interests_set"]);
    expect(metricsFor(CAMPAIGN_ID)).toEqual(["events", "cities", "quests"]);
  });

  it("sets and fixes the target at 1 when chosen, and leaves another metric's target as typed", () => {
    const chosen = withMetric(questDraft, "interests_set");
    expect(chosen).toEqual({ ...questDraft, metric: "interests_set", target: "1" });
    expect(targetFixed(chosen)).toBe(true);
    expect(withMetric(questDraft, "cities")).toEqual({ ...questDraft, metric: "cities" });
    expect(targetFixed(questDraft)).toBe(false);
    expect(questBodyOf(chosen, null)).toMatchObject({
      ok: true,
      body: { metric: "interests_set", target: 1 },
    });
  });

  it("warns when a second one would sit beside one not retired, never about itself", () => {
    const draft = withMetric(questDraft, "interests_set");
    const live = interests("6f1c7a0e-0000-4000-8000-000000000003", "active");
    expect(secondInterestsQuest(view([live]), draft, null)).toBe(true);
    expect(secondInterestsQuest(view([{ ...live, status: "draft" }]), draft, null)).toBe(true);
    expect(secondInterestsQuest(view([live]), draft, live.id)).toBe(false);
    expect(secondInterestsQuest(view([{ ...live, status: "retired" }]), draft, null)).toBe(false);
    expect(secondInterestsQuest(view([quest("active")]), draft, null)).toBe(false);
    expect(secondInterestsQuest(view([live]), questDraft, null)).toBe(false);
    expect(secondInterestsQuest(null, draft, null)).toBe(false);
  });
});

const NOW = Date.parse("2026-12-24T18:00:00.000Z");
const campaign = (
  name: string,
  status: AdminCampaign["status"],
  startsAt: string,
  endsAt: string,
  quests: readonly AdminQuest[] = [],
) => ({
  id: `7f1c7a0e-0000-4000-8000-${name.padStart(12, "0")}`,
  name: { ar: name, en: name },
  startsAt: `${startsAt}T06:00:00.000Z`,
  endsAt: `${endsAt}T06:00:00.000Z`,
  status,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  quests: [...quests],
});
const RUNNING = campaign("1", "published", "2026-12-01", "2027-01-31", [quest("active")]);
const NEXT = campaign("2", "published", "2027-02-01", "2027-02-28");
const LATER = campaign("3", "published", "2027-05-01", "2027-05-31");
const DRAFT = campaign("4", "draft", "2027-01-01", "2027-01-31");
const ENDED = campaign("5", "published", "2026-10-01", "2026-10-31", [quest("retired")]);
const RETIRED = campaign("6", "retired", "2027-01-01", "2027-01-31");
const namesOf = (list: readonly { name: { en: string } }[]) => list.map(({ name }) => name.en);

describe("where a campaign stands", () => {
  it("follows its state and the clock", () => {
    const all = [RUNNING, NEXT, DRAFT, ENDED, RETIRED].map((one) => phaseOf(one, NOW));
    expect(all).toEqual(["running", "upcoming", "draft", "ended", "retired"]);
  });

  it("starts and ends with its own minute", () => {
    expect(phaseOf(NEXT, Date.parse(NEXT.startsAt) - 1)).toBe("upcoming");
    expect(phaseOf(NEXT, Date.parse(NEXT.startsAt))).toBe("running");
    expect(phaseOf(NEXT, Date.parse(NEXT.endsAt))).toBe("ended");
  });
});

describe("the two tabs", () => {
  const all = {
    alwaysOn: [quest("active"), quest("retired"), quest("draft")],
    campaigns: [LATER, DRAFT, RETIRED, NEXT, ENDED, RUNNING],
  };

  it("shows what players have first, then what starts next, then the drafts", () => {
    const { alwaysOn, campaigns } = currentOf(all, NOW);
    expect(alwaysOn.map(({ status }) => status)).toEqual(["active", "draft"]);
    expect(namesOf(campaigns)).toEqual(["1", "2", "3", "4"]);
  });

  it("puts what is over on the other one, the latest first", () => {
    const { campaigns, quests } = pastOf(all, NOW);
    expect(namesOf(campaigns)).toEqual(["6", "5"]);
    expect(campaigns[1]?.quests).toHaveLength(1);
    expect(quests).toEqual([{ quest: quest("retired"), campaign: null }]);
  });

  it("keeps a retired quest of a running campaign apart from those players have", () => {
    const mixed = { ...RUNNING, quests: [quest("active"), quest("retired")] };
    const mixedView = { alwaysOn: [], campaigns: [mixed] };
    expect(currentOf(mixedView, NOW).campaigns[0]?.quests.map(({ status }) => status)).toEqual([
      "active",
    ]);
    expect(pastOf(mixedView, NOW)).toEqual({
      campaigns: [],
      quests: [{ quest: quest("retired"), campaign: mixed }],
    });
  });
});

describe("what the address opens", () => {
  const all = {
    alwaysOn: [quest("active"), interests(OTHER_ID, "retired")],
    campaigns: [NEXT, RUNNING, ENDED],
  };
  const opened = (address: string) => openedBy(all, address, NOW);

  it("is a campaign or a quest that can still be changed", () => {
    expect(opened(NEXT.id)).toEqual({ kind: "campaign", campaign: NEXT });
    expect(opened(QUEST_ID)).toEqual({ kind: "quest", quest: quest("active"), campaign: null });
    expect(opened(ENDED.id)).toBeNull();
    expect(opened(OTHER_ID)).toBeNull();
    expect(opened("nothing")).toBeNull();
  });

  it("is a new quest where one can still be added", () => {
    expect(opened(newQuestIn(null))).toEqual({ kind: "quest", quest: null, campaign: null });
    expect(opened(newQuestIn(NEXT.id))).toEqual({ kind: "quest", quest: null, campaign: NEXT });
    expect(opened(newQuestIn(RUNNING.id))).toBeNull();
  });
});

describe("whether something is another by now", () => {
  const finished = 3;
  const all = {
    alwaysOn: [quest("active")],
    campaigns: [NEXT, { ...RUNNING, quests: [interests(OTHER_ID, "draft")] }],
  };
  const now = {
    alwaysOn: [{ ...quest("active"), finished }],
    campaigns: [NEXT, { ...RUNNING, quests: [{ ...interests(OTHER_ID, "draft"), finished }] }],
  };

  it("finds a quest anywhere, and a player who finishes it changes nothing about it", () => {
    for (const id of [QUEST_ID, OTHER_ID]) {
      expect(questIn(all, id)?.id).toBe(id);
      expect(questIn(now, id)).toEqual(questIn(all, id));
    }
    expect(questIn(now, NEXT.id)).toBeUndefined();
  });

  it("holds a campaign with everything a player gets of it", () => {
    expect(campaignIn(now, RUNNING.id)).toEqual(campaignIn(all, RUNNING.id));
    const added = { ...all, campaigns: [{ ...RUNNING, quests: [quest("active")] }] };
    expect(campaignIn(added, RUNNING.id)).not.toEqual(campaignIn(all, RUNNING.id));
    expect(campaignIn(all, QUEST_ID)).toBeUndefined();
  });

  it("holds of a campaign what its own form changes, and nothing where there is none", () => {
    const { name, status, startsAt, endsAt } = RUNNING;
    expect(standingIn(all, RUNNING.id)).toEqual({ name, status, startsAt, endsAt });
    expect(Object.values(standingIn(all, "nothing"))).toEqual(Array(4).fill(undefined));
  });
});

describe("what a quest still lets change", () => {
  it("takes new quests until the campaign begins", () => {
    expect([null, NEXT, DRAFT].map((home) => takesQuests(home, NOW))).toEqual([true, true, true]);
    expect([RUNNING, ENDED, RETIRED].map((home) => takesQuests(home, NOW))).toEqual([
      false,
      false,
      false,
    ]);
    expect(takesQuests(DRAFT, Date.parse(DRAFT.endsAt))).toBe(false);
  });

  it("fixes what it counts once it can pay", () => {
    expect(isFixed(quest("active"), null)).toBe(true);
    expect(isFixed(quest("draft"), null)).toBe(false);
    expect(isFixed(quest("draft"), NEXT)).toBe(true);
    expect(isFixed(quest("active"), DRAFT)).toBe(false);
    expect(isFixed(null, null)).toBe(false);
  });

  it("knows a save that shows it to players for good", () => {
    const shown = { ...questDraft, status: "active" as const };
    expect(goesLive(shown, null, null)).toBe(true);
    expect(goesLive(shown, quest("draft"), RUNNING)).toBe(true);
    expect(goesLive(shown, quest("active"), null)).toBe(false);
    expect(goesLive(shown, null, DRAFT)).toBe(false);
    expect(goesLive(questDraft, null, null)).toBe(false);
  });

  it("puts a new one after the last, and shows it with its campaign", () => {
    expect(newQuestDraft([], false)).toMatchObject({ position: "1", status: "draft" });
    const last = { ...quest("active"), position: 7 };
    expect(newQuestDraft([quest("active"), last], true)).toMatchObject({
      position: "8",
      status: "active",
    });
    expect(newQuestDraft([{ ...last, position: 1000 }], false).position).toBe("1000");
  });
});
