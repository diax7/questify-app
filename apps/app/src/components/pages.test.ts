import { draw, stylesIn } from "#src/testing/draw.ts";
import { EXPEDITION as c } from "@questify/shared";
import { createElement as h, type ReactNode } from "react";
import { Dimensions } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Camera } from "#src/components/use-camera.ts";

const HOLDS = vi.hoisted(() => ({
  practice: false,
  camera: { granted: true, canAskAgain: true, status: "granted" },
}));
vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("expo-status-bar", () => ({
  StatusBar: ({ style }: Readonly<{ style: string }>) => h("i", { "data-signs": style }),
}));
vi.mock("react-native-safe-area-context", async () => ({
  SafeAreaView: (await import("react-native")).View,
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("expo-keep-awake", () => ({ useKeepAwake: () => undefined }));
vi.mock("expo-camera", () => ({
  CameraView: () => h("video"),
  useCameraPermissions: () => [HOLDS.camera, vi.fn(), vi.fn()],
}));
vi.mock("#src/operator/PracticeStrip.tsx", () => ({
  PracticeStrip: () => (HOLDS.practice ? h("p", null, "practice") : null),
}));
vi.mock("#src/home/PlatformNotices.tsx", () => ({ PlatformNotices: () => null }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({ impactAsync: vi.fn(), notificationAsync: vi.fn() }));

const { AppText } = await import("#src/components/AppText.tsx");
const { Card, Section } = await import("#src/components/Card.tsx");
const { CameraBox, CameraCard } = await import("#src/components/Camera.tsx");
const { CameraPage } = await import("#src/components/CameraPage.tsx");
const { Moment } = await import("#src/components/Moment.tsx");
const { AboveDock } = await import("#src/components/PageBody.tsx");
const { Row, Rows } = await import("#src/components/Row.tsx");
const { Screen } = await import("#src/components/Screen.tsx");
const { Sheet } = await import("#src/components/Sheet.tsx");
const { SwitchRow } = await import("#src/components/SwitchRow.tsx");

const nothing = () => undefined;
const window = (width: number, height: number) =>
  Dimensions.set({ window: { width, height, scale: 1, fontScale: 1 } } as never);
beforeEach(() => {
  window(390, 844);
  HOLDS.practice = false;
  HOLDS.camera = { granted: true, canAskAgain: true, status: "granted" };
});

/** Where a word first stands in the page, to tell what comes before what. */
const at = (html: string, word: string): number => {
  const place = html.indexOf(word);
  expect(place, word).toBeGreaterThan(-1);
  return place;
};
const inOrder = (html: string, words: readonly string[]) => {
  const places = words.map((word) => at(html, word));
  expect(places).toEqual(places.toSorted((a, b) => a - b));
};
/** Everything inside the first box whose own style says this. */
const boxWith = (html: string, style: string): string => {
  const from = html.lastIndexOf("<div", at(html, style));
  let depth = 0;
  for (const tag of html.slice(from).matchAll(/<\/?div/gu)) {
    depth += tag[0] === "<div" ? 1 : -1;
    if (depth === 0) return html.slice(from, from + tag.index);
  }
  return html.slice(from);
};
/** The style of the element whose own text this is. */
const styleOf = (html: string, text: string): Readonly<Record<string, string>> => {
  const [, opening = ""] = new RegExp(`(<[^>]*>)${text}<`, "u").exec(html) ?? [];
  return stylesIn(opening)[0] ?? {};
};
const colourOf = (html: string, text: string) => styleOf(html, text)["color"];
const rgb = (hex: string) =>
  `rgba(${[1, 3, 5].map((from) => Number.parseInt(hex.slice(from, from + 2), 16)).join(",")},1.00)`;

const atNight = (children: ReactNode) => draw(h(Moment, { children }));
const sheet = (more: Partial<Parameters<typeof Sheet>[0]> = {}) =>
  draw(h(Sheet, { visible: true, title: "Rules", onClose: nothing, children: "BODY", ...more }));
/** The colour a sheet asks for the clock and the battery. */
const signs = (html: string) => /data-signs="(\w+)"/u.exec(html)?.[1];
const camera = (language: "ar" | "en" = "en") =>
  draw(h(CameraPage, { title: "Scan", back: true, onRead: nothing, children: "tools" }), {
    language,
  });
/** The frame for the code, as wide as the page less its two margins of 48. */
const finder = (html: string) => boxWith(html, "height:294px");
/** The strip under it that says how a code is doing. */
const signUnder = (look: "busy" | "wrong") => {
  const notice = { text: "Words", look };
  const html = draw(h(CameraPage, { title: "Scan", back: true, onRead: nothing, notice }));
  return boxWith(html, "min-height:48px");
};
/** What a browser that said no is answered with after the person tried again. */
const stillRefused = (language: "ar" | "en") => {
  const refused: Camera = {
    state: "refused",
    act: nothing,
    asking: false,
    noes: 1,
    light: undefined,
    turnLight: nothing,
    didNotStart: nothing,
  };
  return draw(h(CameraCard, { size: "page", camera: refused }), { language });
};
const cameraBox = (on = true) => draw(h(CameraBox, { on, height: 260, onRead: nothing }));

describe("the frame of a page", () => {
  it("shows Back and the title in one header, and its icon leads back in either language", () => {
    const page = h(Screen, { title: "Rules", back: "/help", children: "BODY" });
    const english = draw(page);
    inOrder(english, ['aria-label="Back"', "Rules", "BODY"]);
    expect(english).toMatch(/<h1[^>]*>Rules/u);
    expect(english).toContain('data-icon="chevron-back"');
    const arabic = draw(page, { language: "ar" });
    expect(arabic).toContain('data-icon="chevron-forward"');
    expect(arabic).toContain('aria-label="رجوع"');
  });

  it("gives a first-level page the large title and no Back", () => {
    const first = draw(h(Screen, { title: "Explore" }));
    expect(first).not.toContain('aria-label="Back"');
    const large = Number.parseFloat(styleOf(first, "Explore")["font-size"] ?? "0");
    const inside = draw(h(Screen, { title: "Explore", back: true }));
    expect(large).toBeGreaterThan(
      Number.parseFloat(styleOf(inside, "Explore")["font-size"] ?? "0"),
    );
  });

  it("keeps the lines about the whole page in one place, under the header", () => {
    HOLDS.practice = true;
    const strip = h("p", null, "rehearsal");
    inOrder(draw(h(Screen, { title: "Desk", strip, children: "queue" })), [
      "Desk",
      "practice",
      "rehearsal",
      'aria-live="polite"',
      "queue",
    ]);
  });

  it("keeps clear of the phone's edge below, but not twice above the bar of tabs", () => {
    const page = h(Screen, { title: "Rules", scroll: true, footer: h("b", null, "Agree") });
    expect(draw(page)).toContain("padding-bottom:48px");
    const tab = draw(h(AboveDock, null, page));
    expect(tab).not.toContain("padding-bottom:48px");
    expect(tab).toContain("padding-bottom:14px");
  });

  it("ends as far above the bar of tabs as something of the bar stands up over the page", () => {
    const page = h(Screen, { title: "Tools", scroll: true, footer: h("b", null, "Leave") });
    expect(draw(h(AboveDock, { raised: 20, children: page }))).toContain("padding-bottom:34px");
    const list = h(Screen, { title: "Tools", scroll: true, children: "BODY" });
    expect(draw(h(AboveDock, { raised: 20, children: list }))).toContain("padding-bottom:48px");
  });

  it("holds the action of a page outside what scrolls", () => {
    const page = { title: "Rules", scroll: true, footer: h("b", null, "Agree"), children: "BODY" };
    const html = draw(h(Screen, page));
    const scrolls = boxWith(html, "padding-top:4px");
    expect(scrolls).toContain("BODY");
    expect(scrolls).not.toContain("Agree");
    expect(html).toContain("Agree");
  });
});

describe("words on paper and at night", () => {
  const words = h(AppText, null, "Words");
  const small = h(AppText, { muted: true, key: "note" }, "Note");

  it("take the colour of what they lie on", () => {
    const paper = draw(h(Screen, { title: "Title", children: [words, small] }));
    const night = draw(h(Screen, { tone: "night", title: "Title", children: [words, small] }));
    expect([colourOf(paper, "Title"), colourOf(paper, "Words")]).toEqual([rgb(c.ink), rgb(c.ink)]);
    expect([colourOf(night, "Title"), colourOf(night, "Words")]).toEqual([
      rgb(c.cream),
      rgb(c.cream),
    ]);
    expect(colourOf(night, "Note")).toBe(rgb(c.sand));
  });

  it("are dark again on a light card at night, and light on a dark card by day", () => {
    const light = h(Card, null, words);
    const dark = h(Card, { tone: "night", children: words });
    expect(colourOf(atNight(light), "Words")).toBe(rgb(c.ink));
    expect(colourOf(draw(h(Screen, null, dark)), "Words")).toBe(rgb(c.cream));
  });
});

describe("a sheet", () => {
  it("draws nothing while it is closed", () => {
    expect(sheet({ visible: false })).not.toContain("BODY");
  });

  it("always has its round close button beside the title, also with other words for closing", () => {
    inOrder(sheet(), ["Rules", 'aria-label="Close"', "BODY"]);
    inOrder(sheet({ closeLabel: "Not now" }), ["Rules", 'aria-label="Close"', "BODY", "Not now"]);
  });

  it("leaves the title to its content when it is compact, and keeps the button", () => {
    const html = sheet({ compact: true });
    expect(html).not.toMatch(/>Rules</u);
    expect(html).toContain('aria-label="Close"');
  });

  it("cannot be closed while a request runs", () => {
    const [button = ""] = /<button[^>]*aria-label="Close"[^>]*>/u.exec(sheet({ busy: true })) ?? [];
    expect(button).toContain("disabled");
    expect(sheet()).not.toContain("disabled");
  });

  it("draws nothing of its own when it is bare", () => {
    const html = sheet({ bare: true });
    expect(html).toContain("BODY");
    expect(html).not.toContain("<button");
  });

  it("lies at the bottom of a phone and floats in anything larger", () => {
    expect(sheet()).toContain("border-bottom-width:0px");
    window(1280, 800);
    expect(sheet()).not.toContain("border-bottom-width:0px");
  });
});

describe("the phone's own signs over a sheet", () => {
  it("fit a sheet of the whole height, and stay the page's over a lower one", () => {
    expect(signs(sheet({ page: true }))).toBe("dark");
    expect(signs(sheet({ bare: true, tone: "night" }))).toBe("light");
    expect(signs(sheet())).toBeUndefined();
  });

  it("stay the page's in the middle of a large screen", () => {
    window(1024, 900);
    expect(signs(sheet({ page: true }))).toBeUndefined();
  });
});

describe("a page that is a camera", () => {
  it("has Back and its title over the picture, and its tools under the thumb", () => {
    inOrder(camera(), ["<video", 'aria-label="Back"', "Scan", "tools"]);
  });

  it("opens the other ones from a title that is one of several", () => {
    const pick = { label: "Change station", open: nothing };
    const station = { title: "Coffee", back: true, onRead: nothing } as const;
    inOrder(draw(h(CameraPage, { ...station, pick })), [
      'aria-label="Back"',
      'aria-label="Coffee"',
      ">Coffee<",
      'data-icon="chevron-down"',
    ]);
    expect(draw(h(CameraPage, station))).not.toContain("chevron-down");
  });

  it("puts what matters more in the frame's place while the camera has nothing to do", () => {
    const frame = "inset 0 0 0 2px";
    expect(camera()).toContain(frame);
    const lost = { on: false, instead: h("p", null, "Not counted") };
    const html = draw(h(CameraPage, { title: "Scan", back: true, onRead: nothing, ...lost }));
    expect(html).toContain("Not counted");
    expect(html).not.toContain(frame);
  });

  it("hangs what it says about a code under the frame, which stays where the phone is held up", () => {
    const scan = { title: "Scan", back: true, onRead: nothing } as const;
    const silent = draw(h(CameraPage, scan));
    for (const notice of ["Not a code", { text: "Checking…", look: "busy" } as const]) {
      const html = draw(h(CameraPage, { ...scan, notice }));
      expect(finder(html)).toBe(finder(silent));
      const line = boxWith(html, "top:100%");
      expect(line).toContain("position:absolute");
      expect(line).toContain('role="alert"');
    }
  });

  it("puts a check on its way and a wrong code on strips of their own, told apart by more than colour", () => {
    expect(signUnder("busy")).toContain(`background-color:${rgb(c.result.lost.ground)}`);
    expect(signUnder("busy")).not.toContain("data-icon");
    expect(signUnder("wrong")).toContain(`background-color:${rgb(c.result.refused.ground)}`);
    expect(signUnder("wrong")).toContain('data-icon="close"');
    expect(colourOf(signUnder("wrong"), "Words")).toBe(rgb(c.cream));
  });

  it("tries again in a browser, and says where the camera is allowed only when it still says no", () => {
    HOLDS.camera = { granted: false, canAskAgain: true, status: "denied" };
    const html = camera();
    expect(html).not.toContain("<video");
    inOrder(html, ["Scan", "The camera scans codes", "Try again"]);
    expect(html).not.toContain("Allow the camera");
    expect(camera("ar")).toContain("إعادة المحاولة");
  });

  it("answers a second no in a line that is read out", () => {
    const [, line = ""] = /role="alert"[^>]*>([^<]+)</u.exec(stillRefused("en")) ?? [];
    expect(line).toBe("Allow the camera in your browser&#x27;s settings.");
    inOrder(stillRefused("ar"), ["اسمح بالكاميرا من إعدادات المتصفح.", "إعادة المحاولة"]);
  });

  it("leads to the phone's settings when only they can change it", () => {
    HOLDS.camera = { granted: false, canAskAgain: false, status: "denied" };
    expect(camera()).toContain("Open Settings");
  });

  it("shows no light in a browser, where there is none", () => {
    expect(camera()).not.toContain("flashlight");
  });

  it("keeps a frame of its size inside another page while the camera wakes up", () => {
    expect(cameraBox()).toContain("height:260px");
    HOLDS.camera = { granted: false, canAskAgain: true, status: "undetermined" };
    expect(cameraBox()).toContain("height:260px");
    expect(cameraBox()).not.toContain("<video");
    expect(cameraBox(false)).not.toContain("260px");
  });
});

/** The style of the line over the second of two rows. */
const lineOver = (row: Partial<Parameters<typeof Row>[0]>) => {
  const rows = [h(Row, { title: "One" }), h(Row, { title: "Two", ...row })];
  return stylesIn(draw(h(Rows, null, ...rows))).find(({ height }) => height === "1px");
};

describe("a list", () => {
  it("parts its rows where their words start: behind a picture, or at the edge without one", () => {
    expect(lineOver({ art: "gate-closed" })).toMatchObject({ "margin-left": "74px" });
    expect(lineOver({ icon: "add" })).toMatchObject({ "margin-left": "74px" });
    expect(lineOver({})).toMatchObject({ "margin-left": "16px" });
  });
});

describe("a setting with a switch", () => {
  const row = { title: "operator.practice.title", on: true, disabled: false, onChange: nothing };

  it("has an info button only where its name does not say it all", () => {
    const quiet = draw(h(SwitchRow, row as never));
    expect(quiet).toContain('role="switch"');
    expect(quiet).not.toContain("<button");
    const told = draw(h(SwitchRow, { ...row, about: "operator.practice.hint" } as never));
    expect(told).toMatch(/<button[^>]*aria-label="[^"]*Practice mode/u);
  });

  it("stands in a part whose own rule is behind an info button beside the title", () => {
    const plain = draw(h(Section, { title: "Types", children: "ROWS" }));
    expect(plain).not.toContain("<button");
    const ruled = draw(h(Section, { title: "Types", info: "THE RULE", children: "ROWS" }));
    expect(ruled).toMatch(/<button[^>]*aria-label="[^"]*Types/u);
    expect(ruled).not.toContain("THE RULE");
    inOrder(ruled, ["Types", "<button", "ROWS"]);
  });
});

describe("a moment", () => {
  it("has its content, its one action, and a way past it", () => {
    const html = draw(
      h(Moment, {
        skip: { label: "Skip", onPress: nothing },
        footer: h("b", null, "Next"),
        children: "story",
      }),
    );
    inOrder(html, ["Skip", "story", "Next"]);
  });
});
