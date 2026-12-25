import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sponsorTotals } from "#src/analytics/sponsor";
import { DEFAULT_TERMS, wordParams } from "#src/config/terms";
import {
  completionPageSchema,
  completionsTable,
  exportBodySchema,
  playerPageSchema,
  playersTable,
  redemptionPageSchema,
  redemptionsTable,
  sponsorRows,
  submissionPageSchema,
  submissionsTable,
  surveysRows,
  type ExportStart,
  type SurveyExport,
} from "#src/exports/exports";
import { MESSAGES } from "#src/i18n/messages";
import { createTranslator } from "#src/i18n/translate";
import { csvFile } from "#src/text/csv";

const translate = createTranslator(MESSAGES);
type Key = Parameters<typeof translate>[0];
type Params = Record<string, string | number>;
const english = (key: Key, params?: Params) => translate(key, "en", params);
const arabic = (key: Key, params?: Params) => translate(key, "ar", params);
const ID = "7d9f3f8e-2b1c-4c43-8f0e-0a2b9f9a1111";
const OTHER = "7d9f3f8e-2b1c-4c43-8f0e-0a2b9f9a2222";

const fields: ExportStart["fields"] = [
  { id: ID, kind: "company", label: { ar: null, en: null } },
  { id: OTHER, kind: "custom", label: { ar: "المدينة", en: "City" } },
];
const player = (username: string | null, answers: Record<string, string> = {}) => ({
  username,
  status: "active",
  joinedAt: "2026-10-31 10:00",
  points: 30,
  answers,
});

describe("the players file", () => {
  it("has the username, the join fields in the card order, then status, joined at and points", () => {
    const table = playersTable(fields, "en", english);
    expect(table.header).toEqual(["Username", "Company", "City", "Status", "Joined at", "Points"]);
    expect(table.cells(player("sara", { [ID]: "Acme" }))).toEqual([
      "sara",
      "Acme",
      "",
      "active",
      "2026-10-31 10:00",
      30,
    ]);
  });

  it("names a custom field in the file language and writes Arabic headers", () => {
    expect(playersTable(fields, "ar", arabic).header.slice(0, 3)).toEqual([
      "اسم المستخدم",
      "جهة العمل",
      "المدينة",
    ]);
  });

  it("is the header alone for an event with no players", () => {
    const table = playersTable(fields, "en", english);
    expect(csvFile([table.header])).toBe("﻿Username,Company,City,Status,Joined at,Points\r\n");
  });

  it("writes a text that starts like a formula as text", () => {
    const table = playersTable([], "en", english);
    expect(csvFile([table.cells(player("=HYPERLINK(1)"))])).toContain("'=HYPERLINK(1)");
  });
});

describe("the completions file", () => {
  it("marks a completion the team removed and writes the quest in the file language", () => {
    const table = completionsTable("ar", arabic);
    const row = {
      username: "sara",
      quest: { ar: "المسرح", en: "Stage" },
      category: { ar: null, en: "Hall" },
      completedAt: "2026-10-31 10:00",
      occurrence: 2,
      method: "qr",
      removed: true,
    };
    expect(table.cells(row)).toEqual([
      "sara",
      "المسرح",
      "Hall",
      "2026-10-31 10:00",
      2,
      "qr",
      "نعم",
    ]);
    expect(table.cells({ ...row, removed: false }).at(-1)).toBe("");
  });
});

const pageOfOne = (row: object) => ({ rows: [row], next: null });

describe("a player who deleted their account", () => {
  const completion = {
    username: null,
    quest: { ar: "المسرح", en: "Stage" },
    category: { ar: null, en: "Hall" },
    completedAt: "2026-10-31 10:00",
    occurrence: 1,
    method: "qr",
    removed: false,
  };
  const redemption = {
    username: null,
    reward: { ar: null, en: "Hoodie" },
    price: 40,
    status: "cancelled",
    reservedAt: "2026-10-31 10:00",
    endedAt: "2026-10-31 11:00",
  };
  const submission = {
    username: null,
    quest: { ar: null, en: "Snap" },
    submittedAt: "2026-10-31 10:00",
    status: "pending",
    kind: "text" as const,
    answer: null,
  };

  it("keeps their row in each of the four files, under the deleted player's name in the file language", () => {
    expect(playersTable([], "en", english).cells(player(null))[0]).toBe("Deleted account");
    expect(playersTable([], "ar", arabic).cells(player(null))[0]).toBe("حساب محذوف");
    expect(completionsTable("en", english).cells(completion)[0]).toBe("Deleted account");
    expect(redemptionsTable("ar", arabic).cells(redemption)[0]).toBe("حساب محذوف");
    expect(submissionsTable("en", english).cells(submission)[0]).toBe("Deleted account");
  });

  it("is a row the four page shapes take, while a row with no username field is still refused", () => {
    const { username: _, ...unnamed } = completion;
    expect(playerPageSchema.safeParse(pageOfOne(player(null))).success).toBe(true);
    expect(completionPageSchema.safeParse(pageOfOne(completion)).success).toBe(true);
    expect(redemptionPageSchema.safeParse(pageOfOne(redemption)).success).toBe(true);
    expect(submissionPageSchema.safeParse(pageOfOne(submission)).success).toBe(true);
    expect(completionPageSchema.safeParse(pageOfOne(unnamed)).success).toBe(false);
  });
});

const survey = (total: number): SurveyExport => ({
  quest: { ar: null, en: "Feedback" },
  results: {
    total,
    questions: [
      {
        id: "a",
        kind: "rating",
        text: { ar: null, en: "How was it?" },
        answered: total,
        choices: null,
        average: total === 0 ? null : 4.5,
        texts: null,
      },
    ],
  },
});

const sent = (kind: "text" | "photo", answer: string | null) => ({
  username: "sara",
  quest: { ar: "صورة", en: "Snap" },
  submittedAt: "2026-11-12 10:00",
  status: "pending",
  kind,
  answer,
});
const sentPage = (kind: string) => ({ rows: [{ ...sent("text", "x"), kind }], next: null });

describe("the submissions file", () => {
  it("says each row's kind, so a photo with no caption is not a blank answer", () => {
    const table = submissionsTable("en", english);
    expect(table.header).toEqual(["Username", "Quest", "Sent at", "Status", "Kind", "Answer"]);
    expect(table.cells(sent("photo", null))).toEqual([
      "sara",
      "Snap",
      "2026-11-12 10:00",
      "pending",
      "Photo",
      "",
    ]);
    expect(table.cells(sent("text", "Hi"))[4]).toBe("Text");
    expect(submissionsTable("ar", arabic).cells(sent("photo", "عند المسرح")).slice(4)).toEqual([
      "صورة",
      "عند المسرح",
    ]);
  });

  it("takes only the two kinds from the database", () => {
    expect(submissionPageSchema.safeParse(sentPage("photo")).success).toBe(true);
    expect(submissionPageSchema.safeParse(sentPage("video")).success).toBe(false);
  });
});

describe("the surveys file", () => {
  it("leads every line with the quest and says so when nobody answered", () => {
    expect(surveysRows([survey(0)], "en", english)).toEqual([
      ["Quest", "Question", "Type", "Answer", "Count"],
      ["Feedback", "No answers were received.", "", "", 0],
    ]);
    expect(surveysRows([survey(3)], "en", english)[1]).toEqual([
      "Feedback",
      "Responses",
      "",
      "",
      3,
    ]);
  });

  it("is the header alone for an event with no survey", () => {
    expect(surveysRows([], "en", english)).toHaveLength(1);
  });
});

describe("the sponsor file", () => {
  it("writes totals and items with no player, and a count under the floor in words", () => {
    const rows = sponsorRows(
      sponsorTotals({
        sponsor: { id: ID, name: { ar: null, en: "Acme" } },
        visits: 3,
        completions: 20,
        redemptions: 0,
        quests: [
          { id: ID, title: { ar: null, en: "Stage" }, players: 12 },
          { id: ID, title: { ar: null, en: "Booth" }, players: 1 },
        ],
        categories: [],
        rewards: [],
        souvenirs: [
          { id: ID, name: { ar: null, en: "Gold frame" }, earned: 30 },
          { id: ID, name: { ar: null, en: "Rare title" }, earned: 2 },
        ],
      }),
      "en",
      english,
      "5+",
    );
    expect(rows[1]).toEqual(["Totals", "Acme", "Visits", "Fewer than 5"]);
    expect(rows[2]).toEqual(["Totals", "", "Completions", 20]);
    expect(rows[3]).toEqual(["Totals", "", "Redemptions", 0]);
    expect(rows[4]).toEqual(["Quest", "Stage", "Players", "5+"]);
    expect(rows[5]).toEqual(["Quest", "Booth", "Players", "Fewer than 5"]);
    expect(rows[6]).toEqual(["Souvenir", "Gold frame", "Players", 30]);
    expect(rows[7]).toEqual(["Souvenir", "Rare title", "Players", "Fewer than 5"]);
    expect(JSON.stringify(rows)).not.toMatch(/username/i);
  });
});

describe("the export request", () => {
  it("takes a language and, for a sponsor, the sponsor, and nothing else", () => {
    expect(exportBodySchema.safeParse({ language: "en" }).success).toBe(true);
    expect(exportBodySchema.safeParse({ language: "en", sponsorId: ID }).success).toBe(true);
    expect(exportBodySchema.safeParse({ language: "fr" }).success).toBe(false);
    expect(exportBodySchema.safeParse({ language: "en", email: "x@y.z" }).success).toBe(false);
  });
});

describe("the texts the files print", () => {
  it("wait for no word an event renames: the API writes the files and fills none", () => {
    const keys = new Set<Key>();
    for (const file of ["exports.ts", "../survey-results/survey-results.ts"]) {
      const source = readFileSync(join(import.meta.dirname, file), "utf8");
      for (const [, key = ""] of source.matchAll(/"([a-z]\w*(?:\.\w+)+)"/g)) {
        if (Object.hasOwn(MESSAGES, key)) keys.add(key as Key);
      }
    }
    expect(keys.size).toBeGreaterThan(30);
    const places = Object.keys(wordParams(DEFAULT_TERMS, "en")).map((name) => `{${name}}`);
    const waiting = [...keys].filter((key) =>
      places.some((place) => `${MESSAGES[key].ar} ${MESSAGES[key].en}`.includes(place)),
    );
    expect(waiting).toEqual([]);
  });
});
