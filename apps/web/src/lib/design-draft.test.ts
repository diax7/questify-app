import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LAYOUT,
  DEFAULT_TERMS,
  EVENT_STYLES,
  NO_EVENT_TEXTS,
  cardKey,
  matchingStyle,
  type AccentKey,
  type PreviewLook,
} from "@questify/shared";
import {
  afterSave,
  changedParts,
  draftFrom,
  firstFault,
  heldFrom,
  inLayout,
  inStyle,
  lookShown,
  nameInBar,
  refusedWord,
  saveAtOnce,
  sendParts,
  stillWrong,
  styledOf,
  tabOf,
  withChange,
  withKept,
  withoutChanges,
  withoutStyle,
  type DesignChange,
  type DesignDraft,
  type DesignHeld,
  type DesignPart,
} from "#src/lib/design-draft.ts";
import { addCard, emptySlide, newTextCard, removeCard } from "#src/lib/home-content-editor.ts";
import { withCurrencyIcon, withTermForm } from "#src/lib/terms.ts";
import { withText } from "#src/lib/texts-editor.ts";

const LOOK: PreviewLook = {
  branding: { accent: null },
  terms: DEFAULT_TERMS,
  texts: NO_EVENT_TEXTS,
  layout: DEFAULT_LAYOUT,
};
const START = draftFrom(LOOK);
const PEARLS: DesignDraft["terms"] = {
  ...DEFAULT_TERMS,
  currency: {
    icon: "gem",
    ar: { one: "لؤلؤة", many: "لآلئ" },
    en: { one: "pearl", many: "pearls" },
  },
};
/** A word that is given a name in English alone: what one of it is called, and `text` for more of it. */
const typed = (word: "quest" | "currency", text: string) => ({
  terms: withTermForm(
    withTermForm(START.terms, { word, language: "en", form: "one" }, "hunt"),
    { word, language: "en", form: "many" },
    text,
  ),
});
const withBanner = (title: string): DesignDraft["layout"] => ({
  ...DEFAULT_LAYOUT,
  content: {
    ...DEFAULT_LAYOUT.content,
    banner: [{ ...emptySlide(), title: { ar: title, en: title } }],
  },
});

const pairOf = ({ saved, draft }: DesignHeld) => [saved, draft] as const;

describe("what changed", () => {
  it("names only the parts that differ, in the order they are sent", () => {
    expect(changedParts(START, START)).toEqual([]);
    expect(changedParts(START, { ...START, layout: withBanner("Hi") })).toEqual(["layout"]);
    expect(
      changedParts(START, {
        layout: withBanner("Hi"),
        texts: withText(START.texts, "en", "nav.map", "Atlas"),
        terms: PEARLS,
        branding: { accent: "honey" },
      }),
    ).toEqual(["branding", "terms", "texts", "layout"]);
  });

  it("has nothing to save once a change is taken back", () => {
    const renamed = withText(START.texts, "en", "nav.map", "Atlas");
    expect(
      changedParts(START, {
        ...START,
        branding: { accent: null },
        texts: withText(renamed, "en", "nav.map", " "),
        terms: withCurrencyIcon(withCurrencyIcon(DEFAULT_TERMS, "gem"), "coin"),
      }),
    ).toEqual([]);
  });
});

describe("what the phone shows", () => {
  it("follows every part as it would be saved", () => {
    const shown = lookShown(
      {
        branding: { accent: "honey" },
        terms: PEARLS,
        texts: withText(START.texts, "en", "nav.map", " Atlas "),
        layout: withBanner("Hi"),
      },
      LOOK,
    );
    expect(shown.branding.accent).toBe("honey");
    expect(shown.terms.currency).toEqual(PEARLS.currency);
    expect(shown.texts.en).toEqual({ "nav.map": "Atlas" });
    expect(shown.layout.content.banner).toHaveLength(1);
  });

  it("keeps a word whole while it is typed, and follows the others and the coin", () => {
    const before = { ...LOOK, terms: PEARLS };
    const half = {
      ...START,
      terms: {
        ...withTermForm(
          withTermForm(PEARLS, { word: "currency", language: "en", form: "many" }, ""),
          { word: "currency", language: "ar", form: "many" },
          "",
        ),
        quest: {
          ar: { one: "تحدٍّ", many: "تحديات" },
          en: { one: "challenge", many: "challenges" },
        },
      },
    };
    const shown = lookShown({ ...half, terms: withCurrencyIcon(half.terms, "star") }, before);
    expect(shown.terms.currency).toEqual({ ...PEARLS.currency, icon: "star" });
    expect(shown.terms.quest.en.many).toBe("challenges");
  });

  it("leaves out a slide and a card without words, and nothing else", () => {
    const unfinished = addCard(withBanner(""), newTextCard("abcd1234"));
    const order = ["ranking", ...DEFAULT_LAYOUT.home.order.filter((key) => key !== "ranking")];
    const shown = lookShown(
      {
        ...START,
        layout: {
          ...unfinished,
          home: {
            ...unfinished.home,
            order: [cardKey("abcd1234"), ...order] as typeof unfinished.home.order,
          },
        },
      },
      LOOK,
    );
    expect(shown.layout.content.banner).toEqual([]);
    expect(shown.layout.content.cards).toEqual([]);
    expect(shown.layout.home.order).toEqual(order);
  });
});

describe("what has to be put right first", () => {
  it("finds a word whose plural is in neither language, on the tab it stands on", () => {
    const points = firstFault({ ...START, ...typed("currency", "") }, ["terms"]);
    expect(points).toMatchObject({ part: "terms", field: { word: "currency", form: "many" } });
    expect(points && tabOf(points)).toBe("texts");
    const quest = firstFault({ ...START, ...typed("quest", "7") }, ["terms"]);
    expect(quest).toMatchObject({ field: { word: "quest", language: "en", form: "many" } });
    expect(quest && tabOf(quest)).toBe("texts");
  });

  it("finds a slide without a title, and the block that holds it", () => {
    const fault = firstFault({ ...START, layout: withBanner("") }, ["layout"]);
    expect(fault).toMatchObject({ part: "layout", fault: { where: "banner" } });
    expect(fault && tabOf(fault)).toBe("layout");
    const card = addCard(DEFAULT_LAYOUT, newTextCard("abcd1234"));
    expect(firstFault({ ...START, layout: card }, ["layout"])).toMatchObject({
      fault: { where: "card:abcd1234" },
    });
  });

  it("asks nothing of a part that is not sent", () => {
    expect(firstFault({ ...START, ...typed("quest", "") }, ["branding", "layout"])).toBeNull();
    expect(firstFault(START, ["branding", "terms", "texts", "layout"])).toBeNull();
  });
});

describe("what was found wrong", () => {
  const field = { word: "quest", language: "en", form: "many" } as const;
  const fault = { part: "terms", field: { ...field, language: "ar" } } as const;

  it("stays until it is put right, whatever is typed elsewhere", () => {
    const draft = { ...START, ...typed("quest", "") };
    const found = { fault, draft };
    expect(stillWrong(found, draft)).toBe(true);
    expect(stillWrong(found, { ...draft, branding: { accent: "honey" } })).toBe(true);
    const half = { ...draft, terms: withTermForm(draft.terms, { ...field, form: "one" }, "Hunt") };
    expect(stillWrong(found, half)).toBe(true);
    const whole = { ...half, terms: withTermForm(half.terms, field, "Hunts") };
    expect(stillWrong(found, whole)).toBe(false);
  });

  it("which only the server knows, goes with the first change of that part", () => {
    const found = { fault, draft: START };
    expect(stillWrong(found, START)).toBe(true);
    expect(stillWrong(found, { ...START, ...typed("quest", "hunts") })).toBe(false);
  });
});

describe("saving", () => {
  const draft: DesignDraft = {
    branding: { accent: "honey" },
    terms: PEARLS,
    texts: withText(START.texts, "en", "nav.map", " Atlas "),
    layout: withBanner("Hi"),
  };
  const all: readonly DesignPart[] = ["branding", "terms", "texts", "layout"];

  it("sends the parts one after another, each whole", async () => {
    const running: string[] = [];
    const put = vi.fn(async (part: DesignPart, body: unknown) => {
      running.push(part);
      expect(running).toHaveLength(1);
      await Promise.resolve();
      running.pop();
      return { ok: true, body: { [part]: body } } as const;
    });
    const { kept, refused } = await sendParts(draft, all, put);
    expect(put.mock.calls.map(([part]) => part)).toEqual(all);
    expect(put.mock.calls[0]?.[1]).toEqual({ accent: "honey", logo: null, banner: null });
    expect(refused).toEqual([]);
    expect(changedParts({ ...START, ...kept }, draft)).toEqual([]);
  });

  it("keeps what was taken when one part is refused", async () => {
    const put = vi.fn((part: DesignPart, body: unknown) =>
      Promise.resolve(
        part === "terms"
          ? { ok: false, body: { details: { field: "quest.en.one" } } }
          : { ok: true, body: { [part]: body } },
      ),
    );
    const saved = await sendParts(draft, all, put as never);
    expect(saved.refused.map(({ part }) => part)).toEqual(["terms"]);
    expect(changedParts({ ...START, ...saved.kept }, draft)).toEqual(["terms"]);
    expect(refusedWord(saved, draft)).toEqual({
      part: "terms",
      field: { word: "quest", language: "en", form: "one" },
    });
  });

  it.each([
    ["nobody answers", { ok: false, body: undefined, status: 0 }],
    ["nobody is signed in", { ok: false, body: { code: "session_expired" }, status: 401 }],
  ] as const)("sends nothing more once %s, and keeps what was taken", async (_name, answer) => {
    const put = vi.fn((part: DesignPart, body: unknown) =>
      Promise.resolve(part === "terms" ? answer : ({ ok: true, body: { [part]: body } } as const)),
    );
    const { kept, refused } = await sendParts(draft, all, put);
    expect(put.mock.calls.map(([part]) => part)).toEqual(["branding", "terms"]);
    expect(Object.keys(kept)).toEqual(["branding"]);
    expect(refused.map(({ part }) => part)).toEqual(["terms", "texts", "layout"]);
    expect(refused.every(({ result }) => result === answer)).toBe(true);
  });

  it("puts the server's words into the draft, and never over what was typed meanwhile", () => {
    const kept = { terms: PEARLS, texts: withText(START.texts, "en", "nav.map", "Atlas") };
    const later = { ...draft, terms: DEFAULT_TERMS };
    const after = afterSave(later, draft, kept);
    expect(after.texts.en["nav.map"]).toBe("Atlas");
    expect(after.terms).toBe(DEFAULT_TERMS);
    expect(after.layout).toBe(draft.layout);
  });
});

describe("the draft that is held", () => {
  it("starts as the event is, with the same look on the phone", () => {
    const held = heldFrom(LOOK);
    expect(held.draft).toBe(held.saved);
    expect(held.shown).toBe(LOOK);
  });

  it("takes a change to the phone at once, and taking all of them back brings the old look back", () => {
    const held = withChange(heldFrom(LOOK), () => ({
      branding: { accent: "honey" },
      terms: PEARLS,
    }));
    expect(held.shown.branding.accent).toBe("honey");
    expect(held.shown.terms.currency.icon).toBe("gem");
    const back = withoutChanges(held);
    expect(changedParts(back.saved, back.draft)).toEqual([]);
    expect(back.shown).toEqual(LOOK);
  });

  it("has nothing unsaved after a save, and still what was typed while it ran", () => {
    const held = withChange(heldFrom(LOOK), () => ({ terms: PEARLS }));
    const sent = held.draft;
    const kept = { terms: PEARLS };
    expect(changedParts(...pairOf(withKept(held, sent, kept)))).toEqual([]);
    const typedOn = withChange(held, ({ terms }) => ({
      terms: { ...terms, quest: DEFAULT_TERMS.player },
    }));
    const after = withKept(typedOn, sent, kept);
    expect(changedParts(...pairOf(after))).toEqual(["terms"]);
    expect(after.shown.terms.quest).toEqual(DEFAULT_TERMS.player);
  });
});

const accent = (key: AccentKey) => (): Partial<DesignDraft> => ({ branding: { accent: key } });
const accentsOf = (drafts: readonly DesignDraft[]) => drafts.map(({ branding }) => branding.accent);

/** A page that saves at once, and a server that keeps these parts alone; `meanwhile` runs while a save is on its way. */
function pageAtOnce(
  keeps: readonly DesignPart[],
  meanwhile: (round: number) => void = () => undefined,
) {
  let held: DesignHeld = heldFrom(LOOK);
  const sent: DesignDraft[] = [];
  const turn = (step: (now: DesignHeld) => DesignHeld): void => {
    held = step(held);
  };
  const run = () =>
    saveAtOnce({ now: () => held, turn }, async ({ draft }) => {
      sent.push(draft);
      await Promise.resolve();
      meanwhile(sent.length);
      const kept = Object.fromEntries(keeps.map((part) => [part, draft[part]]));
      turn((now) => withKept(now, draft, kept));
    });
  const choose = (next: DesignChange): void => turn((now) => withChange(now, next));
  return { run, sent, choose, now: () => held };
}

describe("a page that saves every choice as it is made", () => {
  it("sends a choice once, and nothing when nothing was chosen", async () => {
    const { run, sent, choose, now } = pageAtOnce(["branding"]);
    await run();
    expect(sent).toEqual([]);
    choose(accent("honey"));
    await run();
    expect(accentsOf(sent)).toEqual(["honey"]);
    expect(changedParts(...pairOf(now()))).toEqual([]);
  });

  it("sends next what was chosen while a save was on its way: the newest, once", async () => {
    const { run, sent, choose, now } = pageAtOnce(["branding"], (round) => {
      if (round !== 1) return;
      choose(accent("sky"));
      choose(accent("rose"));
    });
    choose(accent("honey"));
    await run();
    expect(accentsOf(sent)).toEqual(["honey", "rose"]);
    expect(now().saved.branding.accent).toBe("rose");
  });

  it("takes back what the server would not keep, and never sends it again by itself", async () => {
    const { run, sent, choose, now } = pageAtOnce(["branding"]);
    choose(() => ({ ...accent("honey")(), layout: withBanner("Hi") }));
    await run();
    expect(sent).toHaveLength(1);
    expect(now().draft.branding.accent).toBe("honey");
    expect(now().draft.layout).toBe(START.layout);
    expect(now().shown.layout).toEqual(LOOK.layout);
  });

  it("still sends what was chosen after a refused one", async () => {
    const { run, sent, choose, now } = pageAtOnce([], (round) => {
      if (round === 1) choose(accent("sky"));
    });
    choose(accent("honey"));
    await run();
    expect(accentsOf(sent)).toEqual(["honey", "sky"]);
    expect(now().draft.branding).toBe(START.branding);
  });
});

describe("a change of the layout alone", () => {
  it("starts from the layout as it is by then, and touches nothing else", () => {
    const changed = withChange(
      withChange(heldFrom(LOOK), () => ({ layout: withBanner("Hi"), terms: PEARLS })),
      inLayout((layout) => ({ ...layout, looks: { ...layout.looks, celebration: "calm" } })),
    );
    expect(changed.draft.layout.content.banner).toHaveLength(1);
    expect(changed.draft.layout.looks.celebration).toBe("calm");
    expect(changed.draft.terms).toBe(PEARLS);
  });
});

describe("a name in the bar", () => {
  it("is the event's own, else Questify's with the event's words in it", () => {
    const own = { ...START, texts: withText(START.texts, "en", "nav.quests", " Hunts ") };
    expect(nameInBar(own, "en", "nav.quests")).toBe("Hunts");
    expect(nameInBar({ ...own, texts: START.texts }, "en", "nav.quests")).toBe("Quests");
    expect(nameInBar({ ...START, ...typed("quest", "") }, "en", "nav.quests")).toBe("Quests");
    const named = {
      ...START,
      terms: {
        ...DEFAULT_TERMS,
        quest: { ...DEFAULT_TERMS.quest, en: { one: "hunt", many: "hunts" } },
      },
    };
    expect(nameInBar(named, "en", "nav.quests")).toBe("Hunts");
    expect(nameInBar(named, "ar", "nav.quests")).not.toBe("Hunts");
  });

  it("is the same in both languages where it is written in one", () => {
    const own = { ...START, texts: withText(START.texts, "en", "nav.map", "Atlas") };
    expect(nameInBar(own, "ar", "nav.map")).toBe("Atlas");
    const word = lookShown({ ...START, ...typed("quest", "hunts") }, LOOK).terms.quest;
    expect([word.ar.many, word.en.many]).toEqual(["hunts", "hunts"]);
  });
});

describe("a style", () => {
  const [, race] = EVENT_STYLES;
  if (race === undefined) throw new Error("there is a second style");
  const before = { ...START, layout: withBanner("Hi"), ...typed("quest", "Hunts") };
  const styled = inStyle(before, race);

  it("sets the look alone, and taking it back brings the look alone back", () => {
    expect(matchingStyle(styledOf(styled))?.id).toBe("race");
    expect(styled.terms.quest.en.many).toBe("Hunts");
    expect(styled.layout.content).toEqual(before.layout.content);
    const typedLater = { ...styled, texts: withText(styled.texts, "en", "nav.map", "Atlas") };
    expect(changedParts(before, withoutStyle(typedLater, styledOf(before)))).toEqual(["texts"]);
  });

  it("keeps the cards made since when it is taken back, and brings none back that was taken away", () => {
    const old = { ...before, layout: addCard(before.layout, newTextCard("oldcard1")) };
    const later = inStyle(old, race);
    const newer = addCard(removeCard(later.layout, "oldcard1"), newTextCard("newcard1"));
    const undone = withoutStyle({ ...later, layout: newer }, styledOf(old));
    expect(undone.layout.content.cards.map(({ id }) => id)).toEqual(["newcard1"]);
    expect(undone.layout.home.order).toEqual([...before.layout.home.order, "card:newcard1"]);
    expect(undone.branding.accent).toBe(before.branding.accent);
    expect(undone.layout.looks).toEqual(before.layout.looks);
  });
});
