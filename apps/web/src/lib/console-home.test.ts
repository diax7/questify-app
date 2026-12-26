import {
  DEFAULT_QUESTIFY_HOME,
  QUESTIFY_HOME_KEYS,
  QUESTIFY_HOME_PROTECTED,
  type QuestifyHome,
  type TapAction,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import { bannerFault, readHomeLayout, sameOrder, slidesOver } from "#src/lib/console-home.ts";
import { emptySlide } from "#src/lib/home-content-editor.ts";

const slide = (title: string, action: TapAction = { type: "none" }) => ({
  title: { ar: "", en: title },
  subtitle: { ar: "", en: "" },
  action,
});
const draft = (banner: QuestifyHome["banner"]): QuestifyHome => ({
  ...DEFAULT_QUESTIFY_HOME,
  banner,
});

describe("the console's reading of Questify home's layout (T-713)", () => {
  it("reads the listed layout and whether it can be reverted", () => {
    const body = {
      order: [...QUESTIFY_HOME_KEYS].toReversed(),
      hidden: ["quests"],
      banner: [slide("A")],
      revertible: true,
    };
    const row = readHomeLayout(body);
    expect(row?.revertible).toBe(true);
    expect(row?.layout.order[0]).toBe("quests");
    expect(row?.layout.hidden).toEqual(["quests"]);
    expect(row?.layout.banner).toHaveLength(1);
  });

  it("makes a layout whole when a block is missing, and drops one that is not a block", () => {
    const row = readHomeLayout({
      order: ["quests", "ghost"],
      hidden: ["ghost"],
      banner: [],
      revertible: false,
    });
    expect(row?.layout.order).toHaveLength(QUESTIFY_HOME_KEYS.length);
    expect(row?.layout.order[0]).toBe("quests");
    expect(row?.layout.hidden).toEqual([]);
  });

  it("answers undefined for a body that is not the listed shape, so the page shows its error", () => {
    for (const body of [
      null,
      "x",
      {},
      { order: [], hidden: [], banner: [] },
      { order: 1, hidden: [], banner: [], revertible: true },
    ]) {
      expect(readHomeLayout(body)).toBeUndefined();
    }
  });
});

describe("what is wrong with a draft, in the admin's words", () => {
  it("is nothing for a layout that can be saved", () => {
    expect(bannerFault(DEFAULT_QUESTIFY_HOME)).toBeNull();
    expect(
      bannerFault(
        draft([slide("A"), slide("B", { type: "link", url: "https://questify.example/b" })]),
      ),
    ).toBeNull();
  });

  it("names the slide that has no title, and the field", () => {
    expect(bannerFault(draft([slide("A"), slide("")]))).toEqual({
      entry: 1,
      field: "title",
      says: { key: "layout.problem.slideTitle", n: 2 },
    });
  });

  it("gives the general line for a problem that is not in a slide, such as a hidden protected block", () => {
    const hidden = { ...DEFAULT_QUESTIFY_HOME, hidden: [...QUESTIFY_HOME_PROTECTED] };
    expect(bannerFault(hidden)).toEqual({
      entry: null,
      field: "hidden",
      says: { key: "layout.problem.other", n: 1 },
    });
  });

  it("asks for an https link when the link is not one", () => {
    expect(
      bannerFault(draft([slide("A", { type: "link", url: "http://questify.example" })])),
    ).toEqual({ entry: 0, field: "url", says: { key: "layout.problem.url", n: 1 } });
  });
});

describe("sameOrder", () => {
  it("is about the blocks alone: their order and which are hidden, not the banner's slides", () => {
    const { order } = DEFAULT_QUESTIFY_HOME;
    expect(sameOrder(DEFAULT_QUESTIFY_HOME, draft([slide("A")]))).toBe(true);
    const turned = { ...DEFAULT_QUESTIFY_HOME, order: order.toReversed() };
    expect(sameOrder(DEFAULT_QUESTIFY_HOME, turned)).toBe(false);
    expect(sameOrder(DEFAULT_QUESTIFY_HOME, { ...DEFAULT_QUESTIFY_HOME, hidden: ["quests"] })).toBe(
      false,
    );
  });
});

const link = (url: string): TapAction => ({ type: "link", url });

describe("slides typed while somebody else saves others", () => {
  it("follows theirs as long as nothing is typed, also where the first one was only offered", () => {
    const theirs = [slide("Theirs")];
    expect(slidesOver({ from: [slide("A")], to: [slide("A")] }, theirs)).toBe(theirs);
    expect(slidesOver({ from: [emptySlide()], to: [emptySlide()] }, theirs)).toBe(theirs);
  });

  it("takes what is written in the slide that was only offered for that slide, not for one more", () => {
    const offered = [emptySlide()];
    expect(slidesOver({ from: offered, to: [slide("Mine")] }, offered)).toEqual([slide("Mine")]);
    expect(slidesOver({ from: offered, to: [] }, offered)).toEqual([]);
  });

  it("puts a new slide after theirs, and never mixes the words of two", () => {
    const over = slidesOver({ from: [emptySlide()], to: [slide("Mine")] }, [slide("Theirs")]);
    expect(over).toEqual([slide("Theirs"), slide("Mine")]);
    const added = { from: [slide("A")], to: [slide("A"), slide("Mine")] };
    expect(slidesOver(added, [slide("A"), slide("Theirs")])).toEqual([
      slide("A"),
      slide("Theirs"),
      slide("Mine"),
    ]);
  });

  it("keeps what was typed in one slide over their other words, and what a tap opens with its address", () => {
    const typed = { from: [slide("A")], to: [slide("A", link("https://questify.example/a"))] };
    expect(slidesOver(typed, [slide("Theirs")])).toEqual([
      slide("Theirs", link("https://questify.example/a")),
    ]);
    const words = { from: [slide("A")], to: [slide("Mine")] };
    expect(slidesOver(words, [slide("A", link("https://questify.example/b"))])).toEqual([
      slide("Mine", link("https://questify.example/b")),
    ]);
  });

  it("stays as typed once a slide was taken away on either side", () => {
    const [a, b] = [slide("A"), slide("B")];
    expect(slidesOver({ from: [a, b], to: [b] }, [a, slide("B2")])).toEqual([b]);
    expect(slidesOver({ from: [a, b], to: [a, slide("Mine")] }, [b])).toEqual([a, slide("Mine")]);
  });
});
