import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PREVIEW_STANDINGS, type Language } from "@questify/shared";
import { phoneAddress, type PhoneState } from "#src/lib/phone-line.ts";
import { PhoneFrame } from "./PhoneFrame.tsx";
import type { LivePhone } from "./usePhone.ts";

const EVENT = "9a979d74-a3cb-4b69-9f4b-a3538e4f760f";

const phoneThat = (line: PhoneState["line"], over: Partial<LivePhone> = {}): LivePhone => ({
  language: "en",
  setLanguage: vi.fn(),
  standing: "first",
  setStanding: vi.fn(),
  line,
  screen: "home",
  open: vi.fn(),
  celebrate: vi.fn(),
  retry: vi.fn(),
  frame: {
    awake: true,
    key: "en.0",
    src: phoneAddress(EVENT, "en"),
    ref: vi.fn(),
    loaded: vi.fn(),
  },
  ...over,
});
const drawn = (phone: LivePhone, language: Language = "en", broken?: { retry: () => void }) =>
  renderToString(createElement(PhoneFrame, { language, phone, broken }));
const PRESSED = /<button[^>]*aria-pressed="true"[^>]*>/gu;
const townIn = (html: string) => /\/site\/(town-[a-z-]+)\.webp/u.exec(html)?.[1];
const frameIn = (html: string): string => /<iframe[^>]*>/u.exec(html)?.[0] ?? "";

describe("the live phone's frame", () => {
  it("may run its scripts and nothing else", () => {
    const frame = frameIn(drawn(phoneThat("ready")));
    expect(frame).toContain('sandbox="allow-scripts"');
    expect(frame).toContain('referrerPolicy="no-referrer"');
    expect(frame).not.toMatch(/ allow=|srcDoc/u);
    expect(frame).toContain(`src="/play/event/${EVENT}?preview=1&amp;lang=en"`);
  });

  it("is named, and is no stop of the keyboard before there is anything in it", () => {
    expect(frameIn(drawn(phoneThat("ready")))).toContain('title="The app"');
    expect(frameIn(drawn(phoneThat("ready")))).not.toContain("tabindex");
    expect(frameIn(drawn(phoneThat("starting")))).toContain('tabindex="-1"');
    expect(frameIn(drawn(phoneThat("failed")))).toContain('tabindex="-1"');
  });

  it("is not in the page before the page itself is done", () => {
    const { frame } = phoneThat("starting");
    const html = drawn(phoneThat("starting", { frame: { ...frame, awake: false } }));
    expect(frameIn(html)).toBe("");
    expect(html).toContain("Loading…");
  });

  it("shows the event's town until the app has drawn itself: in daylight on a first visit, at night at any other moment", () => {
    expect(
      PREVIEW_STANDINGS.map((standing) => townIn(drawn(phoneThat("starting", { standing })))),
    ).toEqual([
      "town-tall-night",
      "town-tall",
      "town-tall-night",
      "town-tall-night",
      "town-tall-night",
    ]);
    expect(townIn(drawn(phoneThat("ready")))).toBeUndefined();
    expect(townIn(drawn(phoneThat("failed")))).toBeUndefined();
  });

  it("offers to try again when it did not start, and stays there in case it still does", () => {
    const html = drawn(phoneThat("failed"));
    expect(html).toContain('role="alert"');
    expect(html).toContain("Try again");
    expect(frameIn(html)).not.toBe("");
    expect(html).not.toContain("Loading…");
  });

  it("has no frame at all when the event could not be read", () => {
    const html = drawn(phoneThat("starting"), "en", { retry: vi.fn() });
    expect(html).toContain("Try again");
    expect(frameIn(html)).toBe("");
  });

  it("says which language it speaks, in both of the dashboard's", () => {
    for (const language of ["ar", "en"] as const) {
      const html = drawn(phoneThat("ready", { language: "ar" }), language);
      expect(html.match(PRESSED)).toHaveLength(1);
      expect(html.match(PRESSED)?.[0]).toContain('lang="ar"');
    }
  });

  it("has no keys of its own beside a page that switches its fields and the phone together", () => {
    const props = { language: "en", phone: phoneThat("ready"), languageKeys: false } as const;
    const html = renderToString(createElement(PhoneFrame, props));
    expect(html).not.toMatch(PRESSED);
    expect(html).toContain("<select");
    expect(frameIn(html)).not.toBe("");
  });
});
