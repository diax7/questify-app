import { describe, expect, it } from "vitest";
import type { HelpAdmin } from "@questify/shared";
import {
  BLANK_HELP,
  arrangeCalls,
  articleCall,
  checkHelp,
  checkPublish,
  helpDraftOf,
  helpFaults,
  helpIdOf,
  helpList,
  isHelpDirty,
  missingIn,
  nextVersion,
  openIn,
  placeOf,
  publishDraftOf,
  readHelp,
  readLegal,
  sameList,
} from "#src/lib/console-legal.ts";

const row: HelpAdmin = {
  id: "join",
  question: { ar: "كيف أنضم؟", en: "How do I join?" },
  answer: { ar: "امسح الرمز.", en: "Scan the code." },
  position: 2,
  published: true,
  updatedAt: "2026-11-02T10:00:00.000Z",
  revertible: false,
};

describe("nextVersion", () => {
  it("raises the last number", () => {
    expect(nextVersion("0.1")).toBe("0.2");
    expect(nextVersion("3")).toBe("4");
    expect(nextVersion("1.0.9")).toBe("1.0.10");
  });
});

describe("checkPublish", () => {
  const draft = { ...publishDraftOf("0.1"), ar: "نص", en: "Text" };
  const faultsOf = (part: Partial<typeof draft>) => {
    const result = checkPublish({ ...draft, ...part });
    return result.ok ? {} : result.faults;
  };

  it("is ready once both texts are written, and leaves an empty note out", () => {
    expect(publishDraftOf("0.1").version).toBe("0.2");
    expect(checkPublish({ ...draft, note: "  " })).toEqual({
      ok: true,
      doc: { version: "0.2", text: { ar: "نص", en: "Text" } },
    });
  });

  it("says what is wrong with each field", () => {
    expect(faultsOf({ version: "v2", en: " " })).toEqual({
      version: { key: "hq.legal.versionWrong", names: [] },
      en: { key: "console.messages.issue.required", names: [] },
    });
    expect(faultsOf({ ar: "English" })).toEqual({
      ar: { key: "console.messages.issue.language", names: [] },
    });
    expect(faultsOf({ ar: "خلال ٣٠ يومًا" })).toEqual({
      ar: { key: "hq.text.digits", names: [] },
    });
    expect(faultsOf({ en: "Text\u200f", note: "\u0007" })).toEqual({
      en: { key: "hq.text.signs", names: [] },
      note: { key: "hq.text.signs", names: [] },
    });
  });

  it("names the places a text leaves open, but not the one the API fills in itself", () => {
    expect(openIn("{{DELETION_PAGE_URL}} {{ CR_NUMBER }}")).toEqual(["CR_NUMBER"]);
    expect(faultsOf({ ar: "رقم {{CR_NUMBER}} وعنوان {{ADDRESS}}" })).toEqual({
      ar: { key: "hq.legal.open", names: ["ADDRESS", "CR_NUMBER"] },
    });
    expect(faultsOf({ en: "Delete it at {{DELETION_PAGE_URL}}" })).toEqual({});
  });

  it("reads the open places the API names, and none from another refusal", () => {
    const refusal = { code: "invalid_catalog", details: { missing: ["ADDRESS", 3] } };
    expect(missingIn(refusal)).toEqual(["ADDRESS"]);
    expect(missingIn({ code: "invalid_catalog", details: { issues: [] } })).toEqual([]);
    expect(missingIn(null)).toEqual([]);
  });
});

describe("a help article's words", () => {
  const place = { position: 2, published: true };
  const faults = (part: Partial<typeof BLANK_HELP>, from = helpDraftOf(row)) => {
    const draft = { ...from, ...part };
    const result = checkHelp(draft, place);
    return result.ok ? {} : helpFaults(draft, result.fields, "en");
  };

  it("turn into the document the API takes, and back", () => {
    const draft = helpDraftOf(row);
    const { question, answer } = row;
    expect(checkHelp(draft, place)).toEqual({ ok: true, doc: { question, answer, ...place } });
    expect(isHelpDirty(row, draft)).toBe(false);
    expect(isHelpDirty(row, { ...draft, answerEn: "Scan it." })).toBe(true);
    expect(isHelpDirty(null, BLANK_HELP)).toBe(false);
    expect(isHelpDirty(null, { ...BLANK_HELP, questionEn: "Why?" })).toBe(true);
  });

  it("send a topic only to a server that knows topics", () => {
    const draft = helpDraftOf(row);
    const knows: HelpAdmin = { ...row, group: "prize" };
    expect(placeOf(row, [row])).toEqual(place);
    expect(placeOf(null, [row])).toEqual({ position: 3, published: true });
    expect(placeOf(knows, [knows])).toEqual({ ...place, group: "prize" });
    expect(placeOf(null, [knows])).toEqual({ position: 3, published: true, group: null });
    expect(checkHelp(draft, { ...place, group: null })).toMatchObject({ doc: { group: null } });
  });

  it("need the question and the answer of a language, and one language is enough", () => {
    expect(faults({ answerAr: "", questionAr: "" })).toEqual({});
    expect(faults({ answerAr: "" })).toEqual({ answerAr: "console.messages.issue.required" });
    expect(faults({ questionEn: " " })).toEqual({ questionEn: "console.messages.issue.required" });
    expect(faults({}, BLANK_HELP)).toEqual({ questionEn: "console.messages.issue.required" });
  });

  it("say why a text is not taken", () => {
    expect(faults({ questionAr: "Why?" })).toEqual({
      questionAr: "console.messages.issue.language",
    });
    expect(faults({ answerAr: "بعد ٣ أيام" })).toEqual({ answerAr: "hq.text.digits" });
  });
});

const idOf = (draft: Partial<typeof BLANK_HELP>, rows: readonly { id: string }[] = []) =>
  helpIdOf({ ...BLANK_HELP, ...draft }, rows, "1a2b3c4d");

describe("helpIdOf", () => {
  it("is made from the English question, and no two articles have the same", () => {
    const draft = { questionEn: "How do I join?" };
    expect(idOf(draft)).toBe("how-do-i-join");
    expect(idOf(draft, [{ id: "how-do-i-join" }, { id: "how-do-i-join-2" }])).toBe(
      "how-do-i-join-3",
    );
    expect(idOf({ questionEn: "3 rules?" })).toBe("rules");
    expect(idOf({ questionEn: "a ".repeat(60) }).length).toBeLessThan(49);
  });

  it("has letters and numbers of its own where there is no English question", () => {
    expect(idOf({ questionAr: "كيف؟" })).toBe("article-1a2b3c4d");
    expect(idOf({ questionAr: "كيف؟", questionEn: "٣؟" })).toBe("article-1a2b3c4d");
  });
});

describe("saving an article", () => {
  const texts = helpDraftOf(row);
  const written = { ...texts, answerEn: "Scan it." };
  const doc = { question: row.question, answer: { ar: row.answer.ar, en: "Scan it." } };
  const path = "/v1/admin/help/join";

  it("sends its texts, with the place and the switch it has by now", () => {
    const now = [{ ...row, position: 7, published: false }];
    const form = { draft: written, published: true, group: undefined };
    expect(articleCall(now, "join", row, form)).toEqual({
      method: "PUT",
      path,
      payload: { ...doc, position: 7, published: false },
    });
  });

  it("sends a topic only where this form changed it", () => {
    const opened: HelpAdmin = { ...row, group: "prize" };
    const now: HelpAdmin[] = [{ ...opened, group: "report" }];
    const sent = (group: HelpAdmin["group"]) =>
      articleCall(now, "join", opened, { draft: written, published: true, group })?.payload;
    expect(sent("prize")).toMatchObject({ group: "report" });
    expect(sent("app")).toMatchObject({ group: "app" });
    expect(sent(null)).toMatchObject({ group: null });
  });

  it("puts a new one last, and sends the same again after a dropped answer", () => {
    const form = { draft: written, published: false, group: undefined };
    const first = articleCall([row], "scan", null, form);
    expect(first).toEqual({
      method: "PUT",
      path: "/v1/admin/help/scan",
      payload: { ...doc, position: 3, published: false },
    });
    const made = { ...row, id: "scan", position: 3, published: false };
    expect(articleCall([row, made], "scan", null, form)).toEqual(first);
  });

  it("sends nothing while a text is not right", () => {
    const form = { draft: { ...texts, answerEn: "" }, published: true, group: undefined };
    expect(articleCall([row], "join", row, form)).toBeNull();
  });
});

describe("the order of the articles", () => {
  const rows = [row, { ...row, id: "points", position: 1, published: false }];

  it("goes by position and knows the hidden ones", () => {
    expect(helpList(rows)).toEqual({ order: ["points", "join"], hidden: ["points"] });
    expect(sameList(helpList(rows), { order: ["points", "join"], hidden: ["points"] })).toBe(true);
    expect(sameList(helpList(rows), { order: ["join", "points"], hidden: ["points"] })).toBe(false);
  });

  it("puts a new article last, where people see it", () => {
    expect(placeOf(null, rows)).toEqual({ position: 3, published: true });
    expect(placeOf(null, [])).toEqual({ position: 1, published: true, group: null });
    expect(placeOf(row, rows)).toEqual({ position: 2, published: true });
  });

  const from = helpList(rows);
  /** What is sent, as "article, place, shown or hidden". */
  const sent = (now: readonly HelpAdmin[], to: typeof from): string[] =>
    arrangeCalls(now, from, to).map(({ path, payload }) => {
      const { position, published } = payload as { position: number; published: boolean };
      return `${path.split("/").at(-1)} ${position} ${published ? "shown" : "hidden"}`;
    });

  it("sends the articles that changed and no other", () => {
    expect(arrangeCalls(rows, from, from)).toEqual([]);
    const { question, answer } = row;
    expect(arrangeCalls(rows, from, { ...from, hidden: [] })).toEqual([
      {
        method: "PUT",
        path: "/v1/admin/help/points",
        payload: { question, answer, position: 1, published: true },
      },
    ]);
    expect(sent(rows, { ...from, order: ["join", "points"] })).toEqual([
      "join 1 shown",
      "points 2 hidden",
    ]);
  });

  it("leaves what a colleague did meanwhile", () => {
    const written = { ar: "امسح.", en: "Scan." };
    const [points, join] = [
      { ...row, id: "points", position: 1, published: false, answer: written },
      { ...row, published: false },
    ];
    const added = { ...row, id: "added", position: 3 };
    // Their texts go along with the new switch, their own switch stays, and nothing else is sent.
    expect(arrangeCalls([points, join, added], from, { ...from, hidden: [] })).toMatchObject([
      { path: "/v1/admin/help/points", payload: { answer: written, published: true } },
    ]);
    // An order made here goes over theirs, with the article this page did not know last.
    expect(sent([join, points, added], { ...from, order: ["join", "points"] })).toEqual([
      "join 1 hidden",
      "points 2 hidden",
    ]);
    // Their order stays as long as none was made here.
    const theirs = [
      { ...join, position: 1 },
      { ...points, position: 2 },
    ];
    expect(sent(theirs, { ...from, hidden: [] })).toEqual(["points 2 shown"]);
    // What is gone by now is not sent.
    expect(sent([join], { ...from, order: ["join", "points"] })).toEqual(["join 1 hidden"]);
  });
});

describe("readers", () => {
  it("answer undefined for a body that is not the expected shape", () => {
    expect(readHelp({ articles: [{ id: "x" }] })).toBeUndefined();
    expect(readHelp(undefined)).toBeUndefined();
    expect(readLegal({ documents: [{ document: "passwords", versions: [] }] })).toBeUndefined();
    expect(readHelp({ articles: [row] })).toEqual([row]);
    expect(readLegal({ documents: [] })).toEqual([]);
  });
});
