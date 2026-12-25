import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PREVIEW_MISSING,
  PREVIEW_REFUSAL,
  PREVIEW_SCREENS,
  dashboardMessage,
  phoneMessage,
  type DashboardMessage,
  type PreviewScreen,
} from "@questify/shared";
import { createClient } from "#src/api/client.ts";
import { oneAtATime } from "#src/api/one-at-a-time.ts";
import { DIRECTION_KEY, LANGUAGE_KEY } from "#src/i18n/preference.ts";
import type { Page } from "#src/preview/page.ts";
import { startPreview, type LivePhone } from "#src/preview/phone.ts";
import { screenAt, stepsTo, type Shown } from "#src/preview/places.ts";
import { preview as onAPhone } from "#src/preview/start.ts";

const SITE = "https://questify.test";
const PATH = "/play/event/11111111-1111-4111-8111-111111111111";
const HOME = "/v1/events/e/home";

/** Everything of the real browser that a preview must never touch: each use throws, as it does in a page with no origin. */
const forbidden = (what: string) => () => {
  throw new Error(`SecurityError: ${what}`);
};

/** A browser window at an address, in a frame of the dashboard or by itself, and what its frame's owner hears. */
function windowAt(address: string, framed = true) {
  const target = new EventTarget();
  const said: { data: unknown; origin: string }[] = [];
  const parent = {
    postMessage: (data: unknown, origin: string) => void said.push({ data, origin }),
  };
  const url = new URL(address, SITE);
  const replace = vi.fn();
  const storage = { getItem: forbidden("storage"), setItem: forbidden("storage") };
  const history = Object.create({
    pushState: forbidden("history"),
    replaceState: forbidden("history"),
    go: forbidden("history"),
    back: forbidden("history"),
    forward: forbidden("history"),
  }) as History;
  const hasFocus = vi.fn(() => false);
  class HTMLElement {
    focused = vi.fn();
    focus(options?: object) {
      this.focused(options);
    }
  }
  const window = {
    location: { origin: SITE, pathname: url.pathname, search: url.search, replace },
    history,
    document: Object.assign(new EventTarget(), { hasFocus }),
    HTMLElement,
    addEventListener: target.addEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    Event,
    localStorage: storage,
    sessionStorage: storage,
    fetch: forbidden("fetch"),
  };
  Object.assign(window, { parent: framed ? parent : window });
  /** Another window speaks to this one. */
  const hear = (data: unknown, from: { source?: unknown; origin?: string } = {}) =>
    target.dispatchEvent(
      Object.assign(new Event("message"), { data, source: parent, origin: SITE, ...from }),
    );
  const tell = (message: DashboardMessage) => hear(dashboardMessage(message));
  const element = new HTMLElement();
  return {
    window: window as unknown as Page & Window,
    said,
    replace,
    hear,
    tell,
    hasFocus,
    element,
  };
}

type Window = Readonly<{
  localStorage: Readonly<{
    length: number;
    key: (index: number) => string | null;
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem: (key: string) => void;
    clear: () => void;
  }>;
  sessionStorage: Window["localStorage"];
  fetch: typeof fetch;
}>;
type History = {
  state: unknown;
  length: number;
  pushState: (state: unknown, title: string, address?: string) => void;
  replaceState: (state: unknown, title: string, address?: string) => void;
  go: (by?: number) => void;
  back: () => void;
  forward: () => void;
};

/** A window with the preview started in it. */
function previewAt(address = `${PATH}?preview=1&lang=ar`) {
  const at = windowAt(address);
  const phone = startPreview(at.window) as LivePhone;
  return { ...at, phone, history: at.window.history as History };
}

const bodyOf = async (answer: Response) => ({ status: answer.status, body: await answer.json() });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("whether a page is the organizer's live phone", () => {
  it("is decided by the mark in its address and by the window that frames it", () => {
    for (const address of [PATH, `${PATH}?preview=0`, `${PATH}?lang=ar`, "/play"]) {
      const { window, said } = windowAt(address);
      const { localStorage: before, fetch: reach } = window;
      expect(startPreview(window), address).toBeUndefined();
      expect(said, address).toEqual([]);
      expect(window.localStorage).toBe(before);
      expect(window.fetch).toBe(reach);
      expect(Object.keys(window.history)).toEqual([]);
    }
    expect(previewAt().phone).toMatchObject({ eventId: PATH.split("/").at(-1) });
  });

  it("is never true of an installed app", () => {
    expect(onAPhone).toBeUndefined();
  });

  it("goes on to the real app when somebody opens the preview's address by itself", () => {
    const { window, said, replace } = windowAt(`${PATH}?preview=1&lang=ar`, false);
    expect(startPreview(window)).toBeUndefined();
    expect(replace).toHaveBeenCalledWith(PATH);
    expect(said).toEqual([]);
  });
});

describe("the storage of a live phone", () => {
  it("knows the language before the app starts, and nothing else", () => {
    const { window } = previewAt();
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe("ar");
    expect(window.localStorage.getItem(DIRECTION_KEY)).toBe("ar");
    expect(window.localStorage.length).toBe(2);
    expect(window.sessionStorage.length).toBe(0);
    const english = previewAt(`${PATH}?preview=1&lang=fr`);
    expect(english.window.localStorage.getItem(LANGUAGE_KEY)).toBe("en");
  });

  it("works as the browser's own, in memory", () => {
    const { sessionStorage } = previewAt().window;
    sessionStorage.setItem("a", "1");
    sessionStorage.setItem("b", "2");
    expect([sessionStorage.key(0), sessionStorage.key(1), sessionStorage.key(2)]).toEqual([
      "a",
      "b",
      null,
    ]);
    sessionStorage.removeItem("a");
    expect(sessionStorage.getItem("a")).toBeNull();
    sessionStorage.clear();
    expect(sessionStorage.length).toBe(0);
  });
});

describe("a call from a live phone", () => {
  it("waits for the dashboard's answers and gets them by address", async () => {
    const { window, tell } = previewAt();
    const asked = window.fetch(`${SITE}${HOME}`);
    let answered = false;
    void asked.then(() => (answered = true));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(answered).toBe(false);
    tell({ type: "answers", answers: { [HOME]: { name: "one" } } });
    expect(await bodyOf(await asked)).toEqual({ status: 200, body: { name: "one" } });
    tell({ type: "answers", answers: { [HOME]: { name: "two" }, "/v1/me?x=1": 1, "/v1/me": 2 } });
    expect((await bodyOf(await window.fetch(`${SITE}${HOME}?day=2`))).body).toEqual({
      name: "two",
    });
    expect((await bodyOf(await window.fetch(`${SITE}/v1/me?x=1`))).body).toBe(1);
    expect((await bodyOf(await window.fetch(new Request(`${SITE}/v1/me?x=2`)))).body).toBe(2);
  });

  it("finds nothing at an address the dashboard did not answer", async () => {
    const { window, tell } = previewAt();
    tell({ type: "answers", answers: {} });
    for (const path of ["/v1/me", "/constructor", "/__proto__"]) {
      expect(await bodyOf(await window.fetch(`${SITE}${path}`)), path).toEqual(PREVIEW_MISSING);
    }
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "post"])(
    "is refused at once when it would change something: %s",
    async (method) => {
      const { window } = previewAt();
      const change = { method, body: "{}" };
      const answer = await window.fetch(`${SITE}/v1/quests/q/scan`, change);
      expect(await bodyOf(answer)).toEqual(PREVIEW_REFUSAL);
      const request = new Request(`${SITE}/v1/me`, change);
      expect((await window.fetch(request)).status).toBe(PREVIEW_REFUSAL.status);
    },
  );

  it("lets the phone know when there is something to draw", async () => {
    const { phone, tell } = previewAt();
    const told = vi.fn();
    void phone.answers().then(told);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(told).not.toHaveBeenCalled();
    tell({ type: "answers", answers: { [HOME]: 1 } });
    await vi.advanceTimersByTimeAsync(0);
    expect(told).toHaveBeenCalledWith({ [HOME]: 1 });
  });

  it("still ends when the app gives it up", async () => {
    const { window } = previewAt();
    const limit = new AbortController();
    const asked = window.fetch(`${SITE}${HOME}`, { signal: limit.signal });
    limit.abort();
    await expect(asked).rejects.toThrow("given up");
    await expect(window.fetch(`${SITE}${HOME}`, { signal: limit.signal })).rejects.toThrow(
      "given up",
    );
  });
});

describe("an edit on a live phone", () => {
  const SHOP = "/v1/events/e/shop";
  /** A phone whose screen has read its two answers, and reads both again when the app comes back, as every screen does. */
  async function standingPhone() {
    const { window, tell } = previewAt();
    const drawn: string[] = [];
    const read = async (path: string) => {
      const { body } = await bodyOf(await window.fetch(`${SITE}${path}`));
      drawn.push(body as string);
    };
    const edit = async (home: string, shop: string) => {
      tell({ type: "answers", answers: { [HOME]: home, [SHOP]: shop } });
      await vi.advanceTimersByTimeAsync(0);
    };
    await edit("home", "shop");
    await Promise.all([read(HOME), read(SHOP)]);
    for (const path of [SHOP, HOME]) {
      const again = oneAtATime(() => read(path));
      const { document } = window as unknown as { document: EventTarget };
      document.addEventListener("visibilitychange", () => void again());
    }
    drawn.length = 0;
    return { drawn, read, edit };
  }

  it("is drawn first; what it has not changed follows a moment later", async () => {
    const { drawn, edit } = await standingPhone();
    await edit("new home", "shop");
    await vi.advanceTimersByTimeAsync(250);
    expect(drawn).toEqual(["new home"]);
    await vi.advanceTimersByTimeAsync(100);
    expect(drawn).toEqual(["new home", "shop"]);
  });

  it("waits for nothing that an edit before it has left behind", async () => {
    const { drawn, edit } = await standingPhone();
    await edit("new home", "shop");
    await vi.advanceTimersByTimeAsync(100);
    await edit("new home", "new shop");
    expect(drawn).toEqual(["new home", "new shop"]);
  });

  it("holds up no screen that somebody opens meanwhile", async () => {
    const { drawn, read, edit } = await standingPhone();
    await edit("new home", "shop");
    void read(SHOP);
    await vi.advanceTimersByTimeAsync(0);
    expect(drawn).toEqual(["new home", "shop"]);
  });
});

describe("the time on a live phone", () => {
  const LIVE = "/v1/events/e/live";
  const START = "2027-01-10T14:00:00.000Z";
  const at = (seconds: number) => new Date(Date.parse(START) + seconds * 1000).toISOString();

  /** A phone that was told what is live, and whether its page was in sight each time the app looked up. */
  async function phoneTold(first: object = {}) {
    const { window, tell } = previewAt();
    const { document } = window as unknown as {
      document: EventTarget & { visibilityState?: string };
    };
    const looks: string[] = [];
    const live = async (body: object) => {
      tell({ type: "answers", answers: { [LIVE]: body, [HOME]: 1 } });
      await vi.advanceTimersByTimeAsync(0);
    };
    const time = async () => (await window.fetch(`${SITE}${LIVE}`)).headers.get("server-now");
    await live({ serverNow: START, ...first });
    document.addEventListener("visibilitychange", () => {
      looks.push(document.visibilityState ?? "in sight");
    });
    return { window, live, time, looks };
  }

  it("is the one the dashboard names, and runs on however often that is said", async () => {
    const { window, live, time } = await phoneTold();
    expect(await time()).toBe(START);
    await vi.advanceTimersByTimeAsync(90_000);
    await live({ serverNow: START });
    expect(await time()).toBe(at(90));
    expect((await window.fetch(`${SITE}${HOME}`)).headers.get("server-now")).toBeNull();
  });

  it("goes with the dashboard's clock while the event runs, and nobody looks up for that", async () => {
    const { live, time, looks } = await phoneTold();
    await vi.advanceTimersByTimeAsync(100_000);
    looks.length = 0;
    await live({ serverNow: at(100.2) });
    expect(looks).toEqual(["in sight"]);
    expect(await time()).toBe(at(100));
  });

  it("leaps when another moment is shown, and the app reads it at once", async () => {
    const { live, time, looks } = await phoneTold();
    await live({ serverNow: at(7_200) });
    expect(looks).toEqual(["hidden", "in sight"]);
    expect(await time()).toBe(at(7_200));
  });

  it("lets the app read at once what is live, too, when that has changed", async () => {
    const { live, looks } = await phoneTold({ community: null });
    await live({ serverNow: START, community: { title: "Light the oasis" } });
    expect(looks).toEqual(["hidden", "in sight"]);
  });
});

describe("an organizer's picture on a live phone", () => {
  const LOGO = "/v1/events/e/images/logo";
  const link = { url: "https://media.test/v1/media/logo", expiresAt: "2027-01-10T14:05:00Z" };

  it("is waited for, because its link comes after the words that name it", async () => {
    const { window, tell } = previewAt();
    const answered = vi.fn();
    tell({ type: "answers", answers: { [HOME]: { name: "one" } } });
    const asked = window.fetch(`${SITE}${LOGO}`);
    void asked.then(answered);
    await vi.advanceTimersByTimeAsync(1_000);
    tell({ type: "answers", answers: { [HOME]: { name: "two" } } });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(answered).not.toHaveBeenCalled();
    tell({ type: "answers", answers: { [LOGO]: link } });
    await vi.advanceTimersByTimeAsync(0);
    expect(answered).toHaveBeenCalledOnce();
    expect(await bodyOf(await asked)).toEqual({ status: 200, body: link });
    expect((await bodyOf(await window.fetch(`${SITE}${LOGO}`))).body).toEqual(link);
  });

  it("is missing at once when the dashboard says that there is none", async () => {
    const { window, tell } = previewAt();
    tell({ type: "answers", answers: { [LOGO]: null } });
    expect(await bodyOf(await window.fetch(`${SITE}${LOGO}`))).toEqual(PREVIEW_MISSING);
  });

  it("is missing in the end, and no lost connection to the app, when nobody says anything", async () => {
    const { window, tell } = previewAt();
    tell({ type: "answers", answers: {} });
    const client = createClient({
      baseUrl: SITE,
      deviceId: () => Promise.resolve("preview"),
      language: () => "ar",
      fetchImpl: window.fetch,
    });
    const asked = client.request({ method: "GET", path: LOGO });
    await vi.runAllTimersAsync();
    expect(await asked).toMatchObject({ kind: "error", status: PREVIEW_MISSING.status });
  });
});

describe("the line between a live phone and the dashboard", () => {
  it("speaks to this site's own window alone", () => {
    const { said, phone } = previewAt();
    phone.say({ type: "at", screen: "rewards" });
    expect(said).toEqual([
      { data: phoneMessage({ type: "hello" }), origin: SITE },
      { data: phoneMessage({ type: "at", screen: "rewards" }), origin: SITE },
    ]);
  });

  it("hears nobody else, and nothing it does not know", () => {
    const { hear, tell, phone } = previewAt();
    const heard: DashboardMessage[] = [];
    const stop = phone.listen((message) => void heard.push(message));
    const celebrate = dashboardMessage({ type: "celebrate" });
    hear(celebrate, { source: {} });
    hear(celebrate, { source: null });
    hear(celebrate, { origin: "https://elsewhere.test" });
    hear(celebrate, { origin: "null" });
    hear({ type: "celebrate" });
    hear(phoneMessage({ type: "ready" }));
    hear("celebrate");
    expect(heard).toEqual([]);
    tell({ type: "celebrate" });
    expect(heard).toMatchObject([{ type: "celebrate" }]);
    stop();
    tell({ type: "celebrate" });
    expect(heard).toHaveLength(1);
  });

  it("lets every open screen read again after an edit, and once more when the edits stop", async () => {
    const { window, tell } = previewAt();
    const returned = vi.fn();
    (window.document as unknown as EventTarget).addEventListener("visibilitychange", returned);
    for (const name of ["a", "ab", "abc"]) {
      tell({ type: "answers", answers: { [HOME]: { name } } });
      await vi.advanceTimersByTimeAsync(40);
    }
    expect(returned).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(returned).toHaveBeenCalledTimes(4);
    tell({ type: "celebrate" });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(returned).toHaveBeenCalledTimes(4);
  });
});

describe("the focus of a live phone", () => {
  it("is taken by nothing in it until a person steps in", () => {
    const { element, hasFocus } = previewAt();
    element.focus();
    expect(element.focused).not.toHaveBeenCalled();
    hasFocus.mockReturnValue(true);
    element.focus({ preventScroll: true });
    expect(element.focused).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  });

  it("is the browser's own in the app as always", () => {
    const { window, element } = windowAt(PATH);
    startPreview(window);
    element.focus();
    expect(element.focused).toHaveBeenCalledOnce();
  });
});

describe("the steps of a live phone", () => {
  it("stay inside the frame and work as a tab's own", async () => {
    const { window, history } = previewAt();
    const turned = vi.fn();
    (window as unknown as EventTarget).addEventListener("popstate", turned);
    expect([history.state, history.length]).toEqual([null, 1]);
    history.replaceState({ id: "home" }, "", PATH);
    history.pushState({ id: "quests" }, "", `${PATH}/quests`);
    history.pushState({ id: "quest" }, "", `${PATH}/quests/q`);
    expect([history.state, history.length]).toEqual([{ id: "quest" }, 3]);
    history.go(-2);
    expect(turned).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(history.state).toEqual({ id: "home" });
    expect(turned).toHaveBeenCalledTimes(1);
    history.forward();
    await vi.runAllTimersAsync();
    expect(history.state).toEqual({ id: "quests" });
    history.pushState({ id: "map" }, "", `${PATH}/map`);
    expect(history.length).toBe(3);
    history.back();
    history.back();
    history.back();
    history.go(5);
    history.go();
    await vi.runAllTimersAsync();
    expect(history.state).toEqual({ id: "home" });
    expect(turned).toHaveBeenCalledTimes(4);
  });
});

const wayFrom = (shown: Shown, screen: PreviewScreen) => stepsTo("e", shown, { screen }).way;

describe("the screens of a live phone", () => {
  const HOME_SHOWN: Shown = { screen: "home", overBar: false, sheet: false, questId: undefined };
  const RANKING_SHOWN: Shown = { ...HOME_SHOWN, screen: "ranking", overBar: true };
  const STAY = { closeSheet: false, way: undefined };

  it("are known by their addresses in this event", () => {
    const elsewhere: Shown = { ...HOME_SHOWN, screen: "other" };
    expect(
      PREVIEW_SCREENS.map((screen) => {
        const { way } = stepsTo("e", elsewhere, { screen });
        return screenAt("e", way?.href ?? "");
      }),
    ).toEqual(PREVIEW_SCREENS);
    for (const address of ["/event/f", "/event/e/help", "/event/e/quests/q", "/home", "/"]) {
      expect(screenAt("e", address), address).toBe("other");
    }
  });

  it("are reached as a person would, with no pile behind them", () => {
    expect(wayFrom(HOME_SHOWN, "rewards")).toEqual({ move: "navigate", href: "/event/e/rewards" });
    expect(wayFrom(HOME_SHOWN, "ranking")).toEqual({ move: "push", href: "/event/e/ranking" });
    expect(wayFrom(RANKING_SHOWN, "info")).toEqual({ move: "replace", href: "/event/e/info" });
    expect(wayFrom(RANKING_SHOWN, "home")).toEqual({ move: "dismissTo", href: "/event/e" });
    // The player's own page stands over the bar as the four do.
    expect(wayFrom(HOME_SHOWN, "profile")).toEqual({ move: "navigate", href: "/event/e/profile" });
  });

  it("name whose page it is", () => {
    const place = { screen: "sponsor", sponsorId: "s" } as const;
    expect(stepsTo("e", HOME_SHOWN, place).way?.href).toBe("/event/e/sponsor?sponsor=s");
    expect(stepsTo("e", { ...HOME_SHOWN, screen: "sponsor" }, place).way).toBeUndefined();
  });

  it("show the map that is meant, with the card of the pin on it", () => {
    const place = { screen: "map", mapId: "m" } as const;
    const hrefs = [place, { ...place, pinId: "p" }].map(
      (one) => stepsTo("e", HOME_SHOWN, one).way?.href,
    );
    expect(hrefs).toEqual(["/event/e/venue?map=m", "/event/e/venue?map=m&pin=p"]);
  });

  it("stay as they are when an edit asks for the one that is shown", () => {
    expect(stepsTo("e", HOME_SHOWN, { screen: "home" })).toEqual(STAY);
    expect(stepsTo("e", RANKING_SHOWN, { screen: "ranking" })).toEqual(STAY);
  });

  it("are seen without the sheet somebody opened over them", () => {
    const under: Shown = { ...HOME_SHOWN, sheet: true };
    expect(stepsTo("e", under, { screen: "home" })).toEqual({ closeSheet: true, way: undefined });
    expect(stepsTo("e", under, { screen: "map" })).toMatchObject({
      closeSheet: true,
      way: { move: "navigate" },
    });
  });

  it("open the quest an edit is about, once", () => {
    const place = { screen: "quests", questId: "q" } as const;
    const quests: Shown = { ...HOME_SHOWN, screen: "quests" };
    const way = { move: "navigate", href: "/event/e/quests?quest=q" };
    expect(stepsTo("e", HOME_SHOWN, place)).toEqual({ closeSheet: false, way });
    expect(stepsTo("e", { ...quests, sheet: true, questId: "q" }, place)).toEqual(STAY);
    // Closed on the phone, or another quest open: this one is shown again.
    expect(stepsTo("e", { ...quests, questId: "q" }, place).way).toEqual(way);
    expect(stepsTo("e", { ...quests, sheet: true, questId: "p" }, place)).toEqual({
      closeSheet: true,
      way,
    });
  });

  it("lose the sheet over them as with the Escape key", () => {
    const { window, phone } = previewAt();
    const pressed: unknown[] = [];
    const listen = (event: Event) => void pressed.push((event as Event & { key?: string }).key);
    (window.document as unknown as EventTarget).addEventListener("keyup", listen);
    phone.closeSheet();
    expect(pressed).toEqual(["Escape"]);
  });
});
