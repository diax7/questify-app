import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  APP_MESSAGES,
  MATRIX_MAX_LIMIT,
  MESSAGES,
  matrixRow,
  type MatrixRow,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  PAGES_ONLY,
  TEXT_LIMIT,
  barOf,
  bodyOf,
  changedPath,
  draftOf,
  editedIn,
  inUse,
  isChanged,
  isSameBody,
  keyPath,
  notOnPhone,
  nowPath,
  reachOf,
  readMatrix,
  readNow,
  readSavedRow,
  revertBody,
  storedIn,
  undoBody,
  wrongIn,
} from "#src/lib/console-translations.ts";

const plain = (stored?: { ar: string | null; en: string | null }): MatrixRow =>
  matrixRow(
    MESSAGES,
    "nav.home",
    stored === undefined ? undefined : { key: "nav.home", ...stored },
  );
const counted = (stored?: { ar: string | null; en: string | null }): MatrixRow =>
  matrixRow(
    MESSAGES,
    "quests.pointsShort",
    stored === undefined ? undefined : { key: "quests.pointsShort", ...stored },
  );

describe("the addresses", () => {
  it("asks for what an admin changed, as many as one answer holds", () => {
    expect(changedPath(0)).toBe("/v1/admin/translations?show=changed&offset=0&limit=100");
    expect(changedPath(200)).toBe("/v1/admin/translations?show=changed&offset=200&limit=100");
  });

  it("escapes a key", () => {
    expect(keyPath("nav.home")).toBe("/v1/admin/translations/nav.home");
    expect(keyPath("a/b")).toBe("/v1/admin/translations/a%2Fb");
  });

  it("asks for one text by its key, which one answer always holds: few keys hold another", () => {
    expect(nowPath("nav.home")).toBe("/v1/admin/translations?q=nav.home&show=all&limit=100");
    const keys = Object.keys(MESSAGES).map((key) => key.toLowerCase());
    const found = keys.map((key) => keys.filter((other) => other.includes(key)).length);
    expect(Math.max(...found)).toBeLessThan(MATRIX_MAX_LIMIT);
  });
});

describe("reading the API's answers", () => {
  it("accepts the matrix and a saved row, and refuses another shape", () => {
    const row = plain();
    expect(readMatrix({ total: 1, areas: [{ area: "nav", count: 8 }], rows: [row] })?.total).toBe(
      1,
    );
    expect(readMatrix({ total: "1" })).toBeUndefined();
    expect(readSavedRow({ row })?.key).toBe("nav.home");
    expect(readSavedRow({ row: { key: "nav.home" } })).toBeUndefined();
    expect(readSavedRow(undefined)).toBeUndefined();
  });
});

describe("editing a row", () => {
  it("starts from the text players see, the shipped one unless an admin changed it", () => {
    expect(draftOf(plain())).toEqual(MESSAGES["nav.home"]);
    expect(draftOf(plain({ ar: null, en: "Start" }))).toEqual({
      ar: MESSAGES["nav.home"].ar,
      en: "Start",
    });
  });

  it("is dirty only when a language differs from what players see, ignoring edges and digits", () => {
    const row = plain();
    const draft = draftOf(row);
    expect(editedIn(row, draft)).toEqual([]);
    expect(editedIn(row, { ...draft, en: `  ${draft.en}  ` })).toEqual([]);
    expect(editedIn(row, { ...draft, en: "Start" })).toEqual(["en"]);
  });

  it("sends only the changed language", () => {
    const row = plain();
    expect(bodyOf(row, { ...draftOf(row), en: "Start" })).toEqual({ en: "Start" });
  });

  it("sends a blank, or the shipped text, as a return to the shipped text", () => {
    const row = plain({ ar: null, en: "Start" });
    expect(bodyOf(row, { ...draftOf(row), en: "  " })).toEqual({ en: "" });
    expect(bodyOf(row, { ...draftOf(row), en: MESSAGES["nav.home"].en })).toEqual({ en: "" });
  });

  it("writes Arabic-Indic digits as 0-9", () => {
    const row = plain();
    expect(bodyOf(row, { ...draftOf(row), ar: "الصفحة ٣" })).toEqual({ ar: "الصفحة 3" });
  });

  it("is wrong in a language that lost a placeholder or has one too many, but not in a blank one", () => {
    const row = counted();
    const draft = draftOf(row);
    expect(wrongIn(row, { ...draft, en: "You have {points}" })).toEqual(["en"]);
    expect(wrongIn(row, { ...draft, en: "{points} {currency} {coins}" })).toEqual(["en"]);
    expect(wrongIn(row, { ar: "نقاط", en: "Points" })).toEqual(["en", "ar"]);
    expect(wrongIn(row, { ...draft, en: "{points} of {currency}" })).toEqual([]);
    expect(wrongIn(row, { ...draft, en: "  " })).toEqual([]);
    expect(wrongIn(row, draft)).toEqual([]);
  });

  it("does not hold an untouched language against a save that fixes the other one", () => {
    const stale = counted({ ar: "لديك نقاط", en: null });
    expect(wrongIn(stale, { ...draftOf(stale), en: "{points} {currency}!" })).toEqual([]);
  });

  it("is wrong over the length the server takes", () => {
    const row = plain();
    const long = (length: number) => ({ ...draftOf(row), en: "a".repeat(length) });
    expect(wrongIn(row, long(TEXT_LIMIT + 1))).toEqual(["en"]);
    expect(wrongIn(row, long(TEXT_LIMIT))).toEqual([]);
  });
});

describe("using the original", () => {
  it("lets a text go that is in use, and one that nobody reads any more", () => {
    const used = plain({ ar: null, en: "Start" });
    expect(bodyOf(used, { ...draftOf(used), en: null })).toEqual({ en: "" });
    const stale = counted({ ar: null, en: "You have gems" });
    expect(editedIn(stale, draftOf(stale))).toEqual([]);
    expect(bodyOf(stale, { ...draftOf(stale), en: null })).toEqual({ en: "" });
    expect(bodyOf(stale, { ...draftOf(stale), en: "" })).toEqual({ en: "" });
    expect(wrongIn(stale, { ...draftOf(stale), en: null })).toEqual([]);
  });

  it("changes nothing where nothing is stored", () => {
    const row = plain();
    expect(editedIn(row, { ar: null, en: null })).toEqual([]);
    expect(editedIn(row, { ...draftOf(row), en: "" })).toEqual([]);
  });

  it("keeps a text nobody reads while only the other language changes", () => {
    const stale = counted({ ar: null, en: "You have gems" });
    const draft = { ...draftOf(stale), ar: "لديك {currency}: {points}" };
    expect(editedIn(stale, draft)).toEqual(["ar"]);
    expect(bodyOf(stale, draft)).toEqual({ ar: "لديك {currency}: {points}" });
  });
});

describe("when people read a change", () => {
  it("is on phones at once, and in the guided setup once its page is opened", () => {
    const row = plain();
    expect(reachOf(row, { ...draftOf(row), en: "Start" })).toBe("phones");
    const setup = matrixRow(MESSAGES, "wizard.quests.name");
    expect(reachOf(setup, { ...draftOf(setup), en: "Which {questMany}?" })).toBe("page");
    const used = plain({ ar: null, en: "Start" });
    expect(reachOf(used, { ...draftOf(used), en: null })).toBe("phones");
  });

  it("is never when only a text goes that nobody reads", () => {
    const stale = counted({ ar: null, en: "You have gems" });
    expect(reachOf(stale, { ...draftOf(stale), en: null })).toBe("nobody");
    expect(reachOf(stale, { en: null, ar: "{points} {currency}" })).toBe("phones");
  });
});

describe("what is looked at again right before a change goes", () => {
  const read = counted({ ar: null, en: "{currency}: {points}" });
  const holds = storedIn(read.key, { en: "Score: {points}" });

  it("is what is stored of the text in the language that is sent", () => {
    expect(holds([plain(), read])).toEqual([["{currency}: {points}"]]);
    expect(holds([counted({ ar: null, en: null })])).toEqual([[null]]);
    expect(storedIn(read.key, { ar: "", en: "" })([read])).toEqual([
      ["{currency}: {points}", null],
    ]);
  });

  it("is not the other language: a colleague may write that one meanwhile", () => {
    expect(holds([{ ...read, stored: { ...read.stored, ar: "{points}" } }])).toEqual(holds([read]));
  });

  it("is nothing for a text that is gone", () => {
    expect(holds([plain()])).toEqual([]);
  });
});

describe("a text whose change would do nothing", () => {
  it("is one the app is built without, whatever its first word", () => {
    expect(["console.title", "studio.save.save", "hq.log"].map(notOnPhone)).toEqual([
      true,
      true,
      true,
    ]);
    expect(["nav.home", "operator.claimTitle", "common.retry"].map(notOnPhone)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("is told key by key where the app and the pages share a first word", () => {
    const quests = Object.keys(MESSAGES).filter((key) => key.startsWith("quests."));
    expect(new Set(quests.map(notOnPhone))).toEqual(new Set([true, false]));
  });

  it("is one of the app's own list that none of its screens draws", () => {
    const app = join(import.meta.dirname, "../../../app");
    const sources = ["app", "src"]
      .flatMap((folder) =>
        readdirSync(join(app, folder), { recursive: true, encoding: "utf8" })
          .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
          .map((file) => readFileSync(join(app, folder, file), "utf8")),
      )
      .join("\n");
    expect(sources).toContain('"nav.home"');
    for (const start of PAGES_ONLY) {
      const keys = Object.keys(APP_MESSAGES).filter((key) => key.startsWith(start));
      expect(keys.length, start).toBeGreaterThan(0);
      expect(keys.every(notOnPhone), start).toBe(true);
      const named = new RegExp(`["'\`]${start.replaceAll(".", "\\.")}`);
      expect(named.test(sources), start).toBe(false);
    }
    // The shared lists that carry these keys to whoever draws them.
    const carriers =
      /\b(?:ACCENTS|CHEER_MINUTES_KEYS|LAYOUT_PRESETS|(?:QUESTIFY_)?HOME_BLOCKS|INFO_SECTIONS)\b/;
    expect(carriers.test(sources)).toBe(false);
    // These come to the app through a shared helper, so a change to them is seen.
    expect(["maps.amenity.prayer", "sponsors.tier.gold"].map(notOnPhone)).toEqual([false, false]);
  });

  it("is not one of the guided setup's: it reads what an admin changed, and no other page does", () => {
    expect(["wizard.join.name", "setup.title"].map(notOnPhone)).toEqual([false, false]);
    const source = join(import.meta.dirname, "..");
    const readers = readdirSync(source, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
      .filter((file) => readFileSync(join(source, file), "utf8").includes('"/v1/translations"'));
    // The other one lays them over the phone beside a page, which shows the app's texts.
    expect(readers.toSorted()).toEqual(["lib/phone-team.ts", "lib/use-setup-wizard.ts"]);
  });
});

describe("a text that stays as it was shipped", () => {
  it("is a legal one, and one that reaches a phone written out already", () => {
    const kept = [
      "signIn.consentBody",
      "push.rewardReady.body",
      "joinField.company",
      "joinCard.title",
    ];
    expect(kept.filter((key) => !Object.hasOwn(MESSAGES, key))).toEqual([]);
    expect(kept.map(barOf)).toEqual(kept.map(() => "locked"));
  });

  it("is no text the app names itself, also where others of its area are written out", () => {
    const own = ["push.channel.offers", "rules.title", "joinCard.request", "nav.home"];
    expect(own.filter((key) => !Object.hasOwn(MESSAGES, key))).toEqual([]);
    expect(own.map(barOf)).toEqual(own.map(() => null));
    expect(barOf("studio.save.save")).toBe("notOnPhone");
  });

  it("is read as it was shipped, whatever is stored for it", () => {
    const row = matrixRow(MESSAGES, "studio.save.save", {
      key: "studio.save.save",
      ar: null,
      en: "Keep",
    });
    expect(inUse(row, "en")).toBe(false);
    expect(readNow(row, "en")).toBe(MESSAGES["studio.save.save"].en);
  });
});

describe("the text people read", () => {
  it("is the changed one while the app can use it, in each language by itself", () => {
    const row = plain({ ar: null, en: "Start" });
    expect([inUse(row, "ar"), inUse(row, "en")]).toEqual([false, true]);
    expect(readNow(row, "en")).toBe("Start");
    expect(readNow(row, "ar")).toBe(MESSAGES["nav.home"].ar);
    const stale = counted({ ar: null, en: "You have gems" });
    expect(inUse(stale, "en")).toBe(false);
    expect(readNow(stale, "en")).toBe(MESSAGES["quests.pointsShort"].en);
  });
});

describe("going back", () => {
  it("is offered only for a key with a change, and returns each changed language", () => {
    expect(isChanged(plain())).toBe(false);
    expect(isChanged(plain({ ar: null, en: "Start" }))).toBe(true);
    expect(revertBody(plain({ ar: null, en: "Start" }))).toEqual({ en: "" });
    expect(revertBody(plain({ ar: "البداية", en: "Start" }))).toEqual({ ar: "", en: "" });
  });

  it("is offered for a stored text the app ignores", () => {
    expect(isChanged(counted({ ar: null, en: "You have gems" }))).toBe(true);
  });

  it("puts back what was sent over, and leaves the other language alone", () => {
    const row = plain({ ar: null, en: "Start" });
    expect(undoBody(row, { en: "Go" })).toEqual({ en: "Start" });
    expect(undoBody(row, { ar: "ابدأ" })).toEqual({ ar: "" });
    expect(undoBody(row, revertBody(row))).toEqual({ en: "Start" });
  });

  it("does not send back a text the server would refuse", () => {
    const stale = counted({ ar: null, en: "You have gems" });
    expect(undoBody(stale, revertBody(stale))).toEqual({ en: "" });
  });

  it("is no way back when it would send the same again", () => {
    const stale = counted({ ar: null, en: "You have gems" });
    expect(isSameBody(undoBody(stale, { en: "" }), { en: "" })).toBe(true);
    const replaced = { en: "{points} {currency}" };
    expect(isSameBody(undoBody(stale, replaced), replaced)).toBe(false);
    const used = plain({ ar: null, en: "Start" });
    expect(isSameBody(undoBody(used, { en: "" }), { en: "" })).toBe(false);
  });
});
