import { draw, stylesIn, type Look } from "#src/testing/draw.ts";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "@babel/parser";
import { createElement as h, type ReactNode } from "react";
import { View } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { Dock, type BarProps } from "#src/components/Dock.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { CommunityBar } from "#src/event/CommunityBar.tsx";
import type { CommunityCard } from "#src/event/community.ts";
import { Town } from "#src/event/Town.tsx";
import { Directed } from "#src/i18n/Directed.tsx";

/**
 * Left and right in Arabic, on a phone and in the browser, for one rule: what mirrors is written with `start`
 * and `end`; what never mirrors sits in a `Directed` box with plain `left` and `right`.
 */
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
vi.mock("#src/api/app-session.ts", () => ({ api: {} }));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ clockOffsetMs: 0 }) }));
vi.mock("#src/platform/haptics.ts", () => ({}));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const HOSTS = [
  { host: "the browser", phone: false },
  { host: "a phone", phone: true },
] as const;

/** The styles of the one part that carries `mark` as its width or height, for example "11px". */
const styleOf = (node: ReactNode, look: Look, mark: string) =>
  stylesIn(draw(node, look)).find((style) => style["width"] === mark || style["height"] === mark);

const marked = (style: object) => h(View, { style: { ...style, width: 11 } });

describe.each(HOSTS)("one-sided styles on $host", ({ phone }) => {
  it.each([
    ["start", "left", "right"],
    ["end", "right", "left"],
    ["marginStart", "margin-left", "margin-right"],
    ["marginEnd", "margin-right", "margin-left"],
    ["paddingStart", "padding-left", "padding-right"],
    ["paddingEnd", "padding-right", "padding-left"],
  ])("%s is %s in English and %s in Arabic", (name, english, arabic) => {
    const part = marked({ [name]: 30 });
    expect(styleOf(part, { phone, language: "en" }, "11px")).toEqual({
      [english]: "30px",
      width: "11px",
    });
    expect(styleOf(part, { phone, language: "ar" }, "11px")).toEqual({
      [arabic]: "30px",
      width: "11px",
    });
  });

  it("keeps plain left and right in a box that never mirrors, in both languages", () => {
    const scene = h(Directed, { direction: "ltr" }, marked({ left: 30, marginRight: 4 }));
    for (const language of ["en", "ar"] as const) {
      expect(styleOf(scene, { phone, language }, "11px")).toEqual({
        left: "30px",
        "margin-right": "4px",
        width: "11px",
      });
    }
  });

  it("gives the words in such a box their own direction back", () => {
    const words = h(Directed, { direction: "rtl" }, marked({ start: 30 }));
    const scene = h(Directed, { direction: "ltr" }, words);
    expect(styleOf(scene, { phone, language: "ar" }, "11px")).toEqual({
      right: "30px",
      width: "11px",
    });
  });
});

it("a phone and the browser disagree about plain left outside such a box, so no file may use it", () => {
  const part = marked({ left: 30 });
  expect(styleOf(part, { phone: false, language: "ar" }, "11px")).toHaveProperty("left", "30px");
  expect(styleOf(part, { phone: true, language: "ar" }, "11px")).toHaveProperty("right", "30px");
});

const GOAL: CommunityCard = {
  goalId: "goal",
  title: { ar: null, en: "Goal" },
  measure: "points",
  target: 100,
  progress: 10,
  status: "reached",
  paidTo: "everyone",
  endsAt: "2026-01-01T00:00:00Z",
  steps: [
    { threshold: 40, isGoal: false, reward: { kind: "unlock" }, reachedAt: null, mine: null },
  ],
  contributed: false,
};

const STAGE = {
  shape: "tall",
  width: 390,
  top: 20,
  height: 713,
  words: 200,
  road: 185,
  guide: 140,
  floor: 713,
  low: false,
} as const;

const dock = () => {
  const bar = { state: { index: 0, routes: [{ key: "a", name: "home" }] }, navigation: {} };
  return h(Dock, {
    ...(bar as unknown as BarProps),
    tabs: [
      { name: "home", title: "nav.scan", icon: "tab-home", badge: 3 },
      { name: "scan", title: "nav.scan" },
    ],
    scan: "nav.scan",
    onScan: () => undefined,
  });
};

/** Where the dock draws the count over a picture. */
const countIn = (look: Look) =>
  stylesIn(draw(dock(), look)).find((style) => style["left"] === "12%" || style["right"] === "12%");

describe.each(HOSTS)("the app's own parts on $host", ({ phone }) => {
  const english = { phone, language: "en" } as const;
  const arabic = { phone, language: "ar" } as const;

  it.each([
    { rows: "with a picture", lead: { icon: "time-outline" }, from: "74px" },
    { rows: "without one", lead: {}, from: "16px" },
  ] as const)("the line between two rows $rows starts under their words", ({ lead, from }) => {
    const row = (title: string) => h(Row, { title, ...lead });
    const list = h(Rows, null, row("One"), row("Two"));
    expect(styleOf(list, english, "1px")).toHaveProperty("margin-left", from);
    expect(styleOf(list, arabic, "1px")).toHaveProperty("margin-right", from);
    expect(styleOf(list, arabic, "1px")).not.toHaveProperty("margin-left");
  });

  it("the sliding choice stands on the chosen one", () => {
    const choices = [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ];
    const pair = h(Segmented, { choices, chosen: "b", onChoose: () => undefined, label: "View" });
    expect(styleOf(pair, english, "50%")).toHaveProperty("left", "50%");
    expect(styleOf(pair, arabic, "50%")).toHaveProperty("right", "50%");
  });

  it("the community goal marks a step from the side the bar fills from", () => {
    const bar = h(CommunityBar, { card: GOAL, zone: "Asia/Riyadh" });
    expect(styleOf(bar, english, "3px")).toHaveProperty("left", "40%");
    expect(styleOf(bar, arabic, "3px")).toHaveProperty("right", "40%");
  });

  it("the town is the same picture in both languages, each light on its lamp", () => {
    const town = h(Town, { eventId: "e", stage: STAGE, light: { lit: 3, night: 1 } });
    const [, ...drawn] = stylesIn(draw(town, english));
    expect(drawn.filter((style) => style["left"] !== undefined).length).toBeGreaterThan(10);
    expect(stylesIn(draw(town, arabic)).slice(1)).toEqual(drawn);
  });

  it("the bar reads from the right in Arabic, with its count on the outer corner of the picture", () => {
    expect(countIn(english)).toHaveProperty("right", "12%");
    expect(countIn(arabic)).toHaveProperty("left", "12%");
  });
});

type Node = { type: string; loc?: { start: { line: number } } | null } & Record<string, any>;
type Place = Readonly<{ element: string; attribute: string }>;

const isNode = (value: unknown): value is Node =>
  typeof (value as { type?: unknown } | null)?.type === "string";

/** The two names of each plain side. A style that has one, or both with different values, is one-sided. */
const PLAIN = [
  ["left", "right"],
  ["marginLeft", "marginRight"],
  ["paddingLeft", "paddingRight"],
  ["borderLeftWidth", "borderRightWidth"],
  ["borderLeftColor", "borderRightColor"],
  ["borderTopLeftRadius", "borderTopRightRadius"],
  ["borderBottomLeftRadius", "borderBottomRightRadius"],
] as const;
/** `left` alone is also a word for what remains: with one of these beside it, it is a place. */
const PLACING = ["position", "top", "bottom", "width", "height"];
const TURNS = /^"(?:ltr|rtl)"|\? *"(?:ltr|rtl)"/u;
/** Only a file with one of these words can be wrong; parsing all the others would take most of the time. */
const NAMES_A_SIDE =
  /\b(?:left|right|direction|(?:margin|padding)(?:Left|Right)|border(?:Top|Bottom)?(?:Left|Right)\w+)\b/u;

function valuesOf(object: Node, text: string): ReadonlyMap<string, string> {
  return new Map(
    (object["properties"] as Node[])
      .filter((entry) => entry.type === "ObjectProperty" && isNode(entry["key"]))
      .map((entry) => [
        String(entry["key"].name ?? entry["key"].value),
        text.slice(entry["value"].start, entry["value"].end),
      ]),
  );
}

/** What is wrong with one style, in the words of the rule. */
function wrongIn(values: ReadonlyMap<string, string>, styled: boolean): string[] {
  const places = styled || PLACING.some((name) => values.has(name));
  const sides = PLAIN.filter(([one, other]) => {
    const named = values.has(one) || values.has(other);
    return named && (one !== "left" || places) && values.get(one) !== values.get(other);
  }).map(([one, other]) => (values.has(one) ? one : other));
  return TURNS.test(values.get("direction") ?? "") ? [...sides, "direction"] : sides;
}

/** Every one-sided plain style and every direction in a file, as "line name". */
function plainSides(text: string): string[] {
  if (!NAMES_A_SIDE.test(text)) return [];
  const found: string[] = [];
  const visit = (value: unknown, place: Place): void => {
    if (Array.isArray(value)) return value.forEach((entry) => visit(entry, place));
    if (!isNode(value)) return;
    let here = place;
    if (value.type === "JSXOpeningElement") here = { element: value["name"].name, attribute: "" };
    if (value.type === "JSXAttribute") here = { ...place, attribute: value["name"].name };
    // The touch area is not a style, and an HTML element in a web file has real sides.
    const skipped = here.attribute === "hitSlop" || /^[a-z]/u.test(here.element ?? "");
    if (value.type === "ObjectExpression" && !skipped) {
      const wrong = wrongIn(valuesOf(value, text), /style$/iu.test(here.attribute));
      found.push(...wrong.map((name) => `${value.loc?.start.line ?? 0} ${name}`));
    }
    for (const [key, child] of Object.entries(value)) if (key !== "loc") visit(child, here);
  };
  const { program } = parse(text, { sourceType: "module", plugins: ["typescript", "jsx"] });
  visit(program, { element: "", attribute: "" });
  // Inside a box that never mirrors the plain sides are right; which styles it holds cannot be told from the code.
  const scene = /<Directed\s[^>]*direction="ltr"/u.test(text);
  return scene ? found.filter((line) => line.endsWith(" direction")) : found;
}

const wrongInCode = (code: string) => plainSides(`const a = ${code};`);

const APP = join(import.meta.dirname, "../..");
const FILES = ["app", "src"].flatMap((folder) =>
  readdirSync(join(APP, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/u.test(entry.name))
    .map((entry) => relative(APP, join(entry.parentPath, entry.name)))
    .filter((file) => !/\.test\.|^src\/testing\//u.test(file) && file !== "src/i18n/Directed.tsx"),
);

describe("every file of the app", () => {
  it("writes no plain side outside a box that never mirrors, and no direction of its own", () => {
    expect(FILES.length).toBeGreaterThan(300);
    const wrong = FILES.flatMap((file) =>
      plainSides(readFileSync(join(APP, file), "utf8")).map((line) => `${file}:${line}`),
    );
    expect(wrong).toEqual([]);
  });

  it("is read right: one side is caught, both sides and words that only look like one are not", () => {
    expect(wrongInCode("<View style={{ left: 3 }} />")).toEqual(["1 left"]);
    expect(wrongInCode("<View style={[s.a, rtl ? { right: x } : null]} />")).toEqual(["1 right"]);
    expect(
      wrongInCode("StyleSheet.create({ a: { position: 'absolute', left: 3, right: 9 } })"),
    ).toEqual(["1 left"]);
    expect(wrongInCode("StyleSheet.create({ a: { marginLeft: 3 } })")).toEqual(["1 marginLeft"]);
    expect(wrongInCode('{ flex: 1, direction: rtl ? "rtl" : "ltr" }')).toEqual(["1 direction"]);
    expect(
      wrongInCode("StyleSheet.create({ a: { position: 'absolute', left: 0, right: 0 } })"),
    ).toEqual([]);
    expect(wrongInCode('t("time.left", { left: 3 })')).toEqual([]);
    expect(wrongInCode("<Pressable hitSlop={{ top: 1, left: 8, right: 4 }} />")).toEqual([]);
    expect(wrongInCode("<canvas style={{ left: 0 }} />")).toEqual([]);
    const scene = '<Directed direction="ltr"><View style={{ left: 3 }} /></Directed>';
    expect(wrongInCode(scene)).toEqual([]);
  });
});
