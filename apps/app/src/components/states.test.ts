import { createElement as h } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { draw } from "#src/testing/draw.ts";
import { reach } from "#src/api/reach.ts";

vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({ impactAsync: vi.fn(), notificationAsync: vi.fn() }));

const { Loaded } = await import("#src/components/Loaded.tsx");
const { SignalStrip } = await import("#src/components/SignalStrip.tsx");
const { AtWork, Failed } = await import("#src/components/StateView.tsx");
const { OnTone } = await import("#src/components/Tone.tsx");
const { RehearsalStrip } = await import("#src/components/RehearsalStrip.tsx");

const wordsOf = (html: string) =>
  html
    .replaceAll(/<[^>]+>/gu, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll(/\s+/gu, " ")
    .trim();

beforeEach(() => {
  vi.useFakeTimers();
  reach.report(true);
  vi.advanceTimersByTime(10_000);
});

/** Two lost calls in a row: what the whole app takes for a lost connection. */
const loseConnection = () => {
  reach.report(false);
  reach.report(false);
};

const read = (data: string | null, failed = false) => ({
  data,
  failed,
  retrying: false,
  retry: () => undefined,
});
const page = (data: string | null, failed = false) =>
  draw(h(Loaded<string>, { read: read(data, failed), children: (shown) => shown }));

describe("a page that reads", () => {
  it("shows an outline first, then its data for as long as there is any", () => {
    expect(page(null)).toContain('role="progressbar"');
    expect(page("Dates")).toBe(page("Dates", true));
    expect(wordsOf(page("Dates", true))).toBe("Dates");
  });

  it("offers the way on when there is nothing to show, with the true reason", () => {
    expect(wordsOf(page(null, true))).toBe("Couldn't load Try again");
    reach.report(false);
    expect(wordsOf(page(null, true))).toBe("No connection Try again");
  });

  it("does not wait behind an outline for a connection that is not there", () => {
    loseConnection();
    expect(wordsOf(page(null))).toBe("No connection Try again");
  });
});

describe("the strips under the header", () => {
  it("speak in the app's language, with an icon no screen reader stumbles over", () => {
    loseConnection();
    const lost = draw(h(SignalStrip), { language: "ar" });
    expect(wordsOf(lost)).toBe("لا يوجد اتصال");
    expect(lost).toMatch(/aria-live="polite"/u);
    reach.report(true);
    expect(wordsOf(draw(h(SignalStrip)))).toBe("Back online");
    vi.advanceTimersByTime(2_000);
    expect(wordsOf(draw(h(SignalStrip)))).toBe("");
  });

  it("say that a rehearsal does not count, only in a rehearsal", () => {
    expect(wordsOf(draw(h(RehearsalStrip, { shown: true })))).not.toBe("");
    expect(wordsOf(draw(h(RehearsalStrip, { shown: false })))).toBe("");
  });
});

/** How many crossed clouds stand there. */
const signs = (html: string) => (html.match(/data-icon="cloud-offline"/gu) ?? []).length;

describe("Failed", () => {
  it("waits with its button while the read is on its way", () => {
    const html = draw(h(Failed, { onRetry: () => undefined, busy: true }));
    expect(html).toMatch(/aria-busy="true"|aria-disabled="true"/u);
  });

  it("has one plain sign for a lost connection where people work, and the fennec for everyone else", () => {
    const failed = h(Failed, { onRetry: () => undefined, busy: false });
    expect(signs(draw(h(AtWork, null, failed)))).toBe(0);
    loseConnection();
    expect(signs(draw(failed))).toBe(0);
    expect(signs(draw(h(AtWork, null, failed)))).toBe(1);
    expect(wordsOf(draw(h(AtWork, null, failed)))).toBe("No connection Try again");
  });

  it("has a high, light button there on a dark page", () => {
    loseConnection();
    const failed = h(Failed, { onRetry: () => undefined, busy: false });
    const night = draw(h(OnTone, { tone: "night" }, h(AtWork, null, failed)));
    expect(night).toContain("min-height:56px");
    expect(draw(h(AtWork, null, failed))).not.toContain("min-height:56px");
  });
});
