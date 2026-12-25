import { draw } from "#src/testing/draw.ts";
import { MESSAGES, type LocalizedText } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Stop } from "#src/join/door-view.ts";

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("#src/api/app-session.ts", () => ({ api: {} }));
vi.mock("#src/platform/PasteButton.tsx", () => ({ PasteButton: () => null }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const { DoorStop } = await import("#src/join/DoorStop.tsx");
const { codeDoor, rehearsalDoor } = await import("#src/join/door.ts");

const nothing = () => undefined;
const code = codeDoor("LANTERN", "link");
type Given = Partial<{ words: LocalizedText; eventId: string; door: typeof code; held: number }>;
const stopped = (stop: Stop, { words, eventId, door = code, held }: Given = {}) =>
  h(DoorStop, {
    view: {
      kind: "stop",
      stop,
      words: words ?? null,
      eventId: eventId ?? null,
      held: held ?? null,
    },
    door,
    busy: false,
    retry: nothing,
    again: nothing,
  });
const STOPS: readonly Stop[] = [
  "not_found",
  "gone",
  "throttled",
  "closed",
  "invited",
  "email",
  "inside",
  "paused",
];

describe("a gate that does not open", () => {
  it.each(STOPS)("says why and leads on: %s", (stop) => {
    for (const language of ["en", "ar"] as const) {
      const html = draw(stopped(stop), { language });
      expect(html).toMatch(/role="alert"/u);
      expect(html).toMatch(/role="button"/u);
    }
  });

  it("leads somebody who is in already to their event, by its own words", () => {
    expect(draw(stopped("inside", { eventId: "e1" }))).toContain(MESSAGES["arrival.goIn"].en);
  });

  it("takes another code where one was not known, and tells a rehearsal's from an event's", () => {
    expect(draw(stopped("not_found"))).toContain(MESSAGES["home.codeLabel"].en);
    // The code that nobody has stands there, to be corrected.
    expect(draw(stopped("not_found"))).toContain('value="LANTERN"');
    const rehearsal = stopped("not_found", { door: rehearsalDoor("ABCD-EFGH") });
    expect(draw(rehearsal, { language: "ar" })).toContain(MESSAGES["rehearsal.notFound"].ar);
  });

  it("leads away while a new try cannot help, and offers one as soon as it can", () => {
    const [again, home] = [MESSAGES["common.retry"].ar, MESSAGES["eventHome.backHome"].ar];
    for (const stop of ["throttled", "paused"] as const) {
      const waits = draw(stopped(stop, { held: Date.now() + 45_000 }), { language: "ar" });
      expect(waits).toContain(home);
      expect(waits).not.toContain(again);
      const open = draw(stopped(stop, { held: Date.now() - 1 }), { language: "ar" });
      expect(open.indexOf(again)).toBeGreaterThan(-1);
      expect(open.indexOf(again)).toBeLessThan(open.indexOf(home));
    }
    const waits = draw(stopped("throttled", { held: Date.now() + 45_000 }), { language: "ar" });
    expect(waits).toMatch(/حاول مرة أخرى بعد 0:4[45]/u);
  });

  it("has a short heading of its own, with what Questify's team wrote under it", () => {
    const words = { en: "Back at 20:00.", ar: "نعود الساعة 20:00." };
    const paused = draw(stopped("paused", { words }), { language: "ar" });
    expect(paused.indexOf(MESSAGES["arrival.backSoon"].ar)).toBeLessThan(paused.indexOf(words.ar));
    const invited = draw(stopped("invited", { words }), { language: "ar" });
    expect(invited).toContain(MESSAGES["arrival.inviteOnly"].ar);
    expect(invited).not.toContain(words.ar);
  });

  it("says the server's own words, with an email's domain in its own direction", () => {
    const words = { en: "Only @oasis.example.", ar: "فقط: @lantern.test، @oasis.example" };
    expect(draw(stopped("email", { words }), { language: "ar" })).toContain(
      "فقط: \u2066@lantern.test\u2069، \u2066@oasis.example\u2069",
    );
    expect(draw(stopped("email", { words }))).toContain("Only \u2066@oasis.example\u2069.");
  });
});
