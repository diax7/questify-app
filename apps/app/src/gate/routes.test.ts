import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getRoutes } from "expo-router/build/getRoutes.js";
import { findDivergentState } from "expo-router/build/global-state/stateUtils.js";
import { matchDynamicName } from "expo-router/build/matchers.js";
import { describe, expect, it } from "vitest";

type Page = Readonly<{ route: string; contextKey: string; children: readonly Page[] }>;
type Opened = Readonly<{ name: string; params: object; state?: Readonly<{ routes: Opened[] }> }>;

const PAGES = join(import.meta.dirname, "../../app");
const files = readdirSync(PAGES, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".tsx"))
  .map((file) => `./${file.replaceAll("\\", "/")}`);
/** The app's own pages, nested as the router nests them; it asks only for their names. */
const root = getRoutes(
  Object.assign(() => ({ default: () => null }), {
    keys: () => files,
    resolve: (file: string) => file,
    id: "app",
  }),
) as unknown as Page;

/** What the router holds while this page is open: every frame on the way to it, down to the page. */
function opened(page: Page, file: string, params: object): Opened | undefined {
  if (page.contextKey === file) return { name: page.route, params };
  for (const child of page.children) {
    const inside = opened(child, file, params);
    if (inside !== undefined) return { name: page.route, params, state: { routes: [inside] } };
  }
  return undefined;
}

const stateAt = (file: string, eventId: string) =>
  opened(root, file, { eventId })?.state as Parameters<typeof findDivergentState>[0];

/** The frame the router changes when another page is asked for. */
const changed = (from: readonly [string, string], to: readonly [string, string]) =>
  findDivergentState(stateAt(...to), stateAt(...from) as never).actionStateRoute?.["name"];

/** A name in brackets only groups pages: it stands in no address. */
const isGroup = (page: Page): boolean => /^\(.+\)$/u.test(page.route);
const hasFirst = (frame: Page): boolean =>
  frame.children.some((page) => page.route === "index" || (isGroup(page) && hasFirst(page)));

const framesOf = (page: Page): Page[] =>
  page.children
    .filter((child) => child.children.length > 0)
    .flatMap((child) => [child, ...framesOf(child)]);

describe("the way from one event to another", () => {
  const HOME = "./event/[eventId]/(tabs)/index.tsx";
  const RANKING = "./event/[eventId]/ranking.tsx";

  it("opens the other event, from its switcher and from a notification", () => {
    expect(changed([HOME, "a"], [HOME, "b"])).toBe("[eventId]");
    expect(changed([RANKING, "a"], [RANKING, "b"])).toBe("[eventId]");
    expect(changed([HOME, "a"], [RANKING, "b"])).toBe("[eventId]");
  });

  it("stays in the event between its own pages", () => {
    expect(changed([HOME, "a"], [RANKING, "a"])).toBe("ranking");
  });

  it("is the same for an operator who works at two events", () => {
    const INBOX = "./operator/[eventId]/(tabs)/inbox.tsx";
    expect(changed([INBOX, "a"], [INBOX, "b"])).toBe("[eventId]");
  });
});

it("every frame with a changing address is a folder of its own, or the router keeps the old one open", () => {
  const changing = framesOf(root).filter((frame) => frame.route.includes("["));
  expect(changing.length).toBeGreaterThan(1);
  const unseen = changing.filter((frame) => matchDynamicName(frame.route) === undefined);
  expect(unseen.map((frame) => frame.route)).toEqual([]);
});

it("every frame has a first page, or a shortened address opens one that needs more than it says", () => {
  const without = framesOf(root).filter((frame) => !isGroup(frame) && !hasFirst(frame));
  expect(without.map((frame) => frame.contextKey)).toEqual([]);
});

describe("the pages' addresses", () => {
  /** A finished build takes the web's folder off the front of every address, also when it is only the start of a word. */
  it("never start with the name of the folder the web build stands in", () => {
    const { expo } = JSON.parse(readFileSync(join(PAGES, "../app.json"), "utf8"));
    const folder = String(expo.experiments.baseUrl).slice(1);
    expect(folder).not.toBe("");
    const names = files.map((file) => file.slice(2).replace(/^\([^)]+\)\//u, ""));
    expect(names.filter((name) => name.startsWith(folder))).toEqual([]);
  });
});
