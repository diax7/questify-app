import { describe, expect, it } from "vitest";
import {
  codeAt,
  foundIn,
  nameOfCode,
  readCodes,
  replaceCode,
  signAt,
  signHref,
  signId,
  stageShown,
  stagesOf,
  type PrintedCode,
} from "#src/lib/qr-codes.ts";

const both = (ar: string, en: string) => ({ ar, en });
const SOUK = both("السوق الليلي", "The Night Souk");
const PALM = both("النخلة الخفية", "The Hidden Palm");
const GATE = both("البوابة", "The Gate");

/** `GET …/codes` as the server answers it: the quests' codes in the order of the trail, the secret ones apart. */
const ANSWER = {
  codes: [
    {
      questId: "passport",
      categoryId: "souk",
      category: SOUK,
      title: both("جواز أختام السوق", "Souk stamp passport"),
      stepId: "step-1",
      step: both("ممر البهارات", "Spice alley"),
      version: 1,
      url: "https://questify.test/q/one",
    },
    {
      questId: "passport",
      categoryId: "souk",
      category: SOUK,
      title: both("جواز أختام السوق", "Souk stamp passport"),
      stepId: "step-2",
      step: both("ركن الفخار", "Pottery corner"),
      version: 3,
      url: "https://questify.test/q/two",
    },
    {
      questId: "palm-scan",
      categoryId: "palm",
      category: PALM,
      title: both("اعثر على النخلة", "Find the palm"),
      stepId: null,
      step: null,
      version: 1,
      url: "https://questify.test/q/three",
    },
  ],
  secrets: [
    { categoryId: "palm", category: PALM, version: 2, url: "https://questify.test/q/secret" },
    { categoryId: "gate", category: GATE, version: 1, url: "https://questify.test/q/gate" },
  ],
};

const codes = readCodes(ANSWER) ?? [];
const ids = (list: readonly PrintedCode[]) => list.map(({ id }) => id);
const at = (id: string): PrintedCode => {
  const found = codes.find((code) => code.id === id);
  if (found === undefined) throw new Error(`no code ${id}`);
  return found;
};

describe("the codes an event prints", () => {
  it("stand stage by stage, a hidden stage's secret code before those of its quests", () => {
    expect(ids(codes)).toEqual(["step-1", "step-2", "palm", "palm-scan", "gate"]);
    expect(codes.map(({ kind }) => kind)).toEqual(["step", "step", "secret", "quest", "secret"]);
  });

  it("carry the quest they belong to, and a secret one its stage's name", () => {
    expect(at("step-2")).toMatchObject({ questId: "passport", stageId: "souk", version: 3 });
    expect(at("palm")).toMatchObject({ questId: null, title: PALM, version: 2 });
  });

  it.each([undefined, null, [], {}, { codes: [] }, { codes: "none", secrets: [] }])(
    "are nothing in an answer of another kind: %j",
    (body) => {
      expect(readCodes(body)).toBeUndefined();
    },
  );

  it("are counted by stage, in the order of the trail", () => {
    expect(stagesOf(codes)).toEqual([
      { id: "souk", name: SOUK, count: 2 },
      { id: "palm", name: PALM, count: 2 },
      { id: "gate", name: GATE, count: 1 },
    ]);
  });
});

describe("finding a code", () => {
  it.each([
    ["all", "", ["step-1", "step-2", "palm", "palm-scan", "gate"]],
    ["palm", "", ["palm", "palm-scan"]],
    ["a stage that is gone", "", ["step-1", "step-2", "palm", "palm-scan", "gate"]],
    ["all", "pottery", ["step-2"]],
    ["all", "الفخار", ["step-2"]],
    ["all", "souk passport", ["step-1", "step-2"]],
    ["palm", "souk", []],
  ])("in stage %s with the words “%s”", (show, query, found) => {
    expect(ids(foundIn(codes, { stage: stageShown(codes, show), query }))).toEqual(found);
  });

  it("finds the quests without a sign the same way, none in a stage that has only signs", () => {
    const quest = { id: "lantern", stageId: "gate", stage: GATE, title: both("فانوس", "Lantern") };
    const list = [{ ...quest, step: null }];
    expect(foundIn(list, { stage: "gate", query: "" })).toEqual(list);
    expect(foundIn(list, { stage: null, query: "البوابة" })).toEqual(list);
    expect(foundIn(list, { stage: "souk", query: "" })).toEqual([]);
  });

  it("goes by the code's own id in an address, or by its quest's, whose first step it then is", () => {
    expect(codeAt(codes, "#code-step-2")?.id).toBe("step-2");
    expect(codeAt(codes, "#code-passport")?.id).toBe("step-1");
    expect(codeAt(codes, "#code-palm")?.kind).toBe("secret");
    expect(codeAt(codes, `#${signId(at("palm-scan"))}`)?.id).toBe("palm-scan");
  });

  it.each(["", "#code-", "#code-null", "#palm", "#code-nobody"])("finds none for “%s”", (hash) => {
    expect(codeAt(codes, hash)).toBeUndefined();
  });

  it("is led to by a link: to the sign, to a stamp card's first, or to the line of a quest without one", () => {
    const led = (id: string) => signAt(codes, new URL(signHref("https://q.test/e", id)).hash);
    expect(led("palm-scan")).toBe("code-palm-scan");
    expect(led("passport")).toBe("code-step-1");
    expect(led("a-quest-without")).toBe("code-a-quest-without");
    expect(signHref("/en/events/one", "palm")).toBe("/en/events/one/codes#code-palm");
    expect(signAt(codes, "#main")).toBeNull();
    expect(signAt(codes, "")).toBeNull();
  });
});

describe("one code", () => {
  it("is named by its quest and its step, in the reader's language or the one it was written in", () => {
    expect(nameOfCode(at("step-2"), "en")).toBe("Souk stamp passport - Pottery corner");
    expect(nameOfCode(at("step-2"), "ar")).toBe("جواز أختام السوق - ركن الفخار");
    expect(nameOfCode(at("palm-scan"), "en")).toBe("Find the palm");
    expect(nameOfCode({ title: { ar: "البوابة", en: null }, step: null }, "en")).toBe("البوابة");
  });

  it("is replaced where it lives", () => {
    expect(["palm-scan", "step-1", "gate"].map((id) => replaceCode(at(id)))).toEqual([
      { method: "POST", path: "/quests/palm-scan/qr/regenerate" },
      { method: "POST", path: "/steps/step-1/qr/regenerate" },
      { method: "POST", path: "/categories/gate/reveal/regenerate" },
    ]);
  });
});
