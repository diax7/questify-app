import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { phoneMessage, readDashboardMessage, type PhoneMessage } from "@questify/shared";
import { PATIENCE_MS, PHONE_SANDBOX, createPhone, phoneAddress } from "./phone-line.ts";
import { isPlayPreview, playContentSecurityPolicy, playPreviewPolicy } from "./security-headers.ts";

const EVENT = "9a979d74-a3cb-4b69-9f4b-a3538e4f760f";
/** An event with a shop and a ranking, and without an agenda. */
const ANSWERS = {
  "/v1/me": { player: null },
  [`/v1/events/${EVENT}/shop`]: {},
  [`/v1/events/${EVENT}/ranking`]: {},
};

type Listener = (event: Readonly<{ source: unknown; data: unknown }>) => void;

/** A frame that writes down what it is told. */
const newFrame = () => {
  const said: unknown[] = [];
  const contentWindow = {
    postMessage: (data: unknown, origin: string) => void said.push([data, origin]),
  };
  return { contentWindow, said };
};

/** A page with a phone in it: `said` is all the phone was told, `speak` is a message from any window. */
function standingPhone() {
  const listeners = new Set<Listener>();
  const page = {
    addEventListener: (_: "message", listener: Listener) => void listeners.add(listener),
    removeEventListener: (_: "message", listener: Listener) => void listeners.delete(listener),
  };
  const phone = createPhone();
  const spoke = vi.fn();
  const stop = phone.listen(page, spoke);
  const frame = newFrame();
  phone.stand(frame);
  const speak = (data: unknown, source: unknown = frame.contentWindow) => {
    for (const listener of listeners) listener({ source, data });
  };
  return {
    phone,
    frame,
    spoke,
    stop,
    speak,
    listeners,
    say: (message: PhoneMessage, source?: unknown) => speak(phoneMessage(message), source),
    /** What the phone heard, message by message, and nothing the shared schema does not know. */
    told: (of = frame) => of.said.map((entry) => readDashboardMessage((entry as unknown[])[0])),
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("the phone's address", () => {
  it("is the one address the server locks, in each language", () => {
    for (const language of ["ar", "en"] as const) {
      const url = new URL(phoneAddress(EVENT, language), "https://dashboard.test");
      expect(isPlayPreview(url)).toBe(true);
      expect(url.searchParams.get("lang")).toBe(language);
    }
  });

  it("gets the same narrow sandbox from the frame and from the server", () => {
    expect(PHONE_SANDBOX).toBe("allow-scripts");
    expect(playPreviewPolicy()).toContain(`sandbox ${PHONE_SANDBOX}`);
    expect(playPreviewPolicy()).toContain("connect-src 'none'");
    // The player's own page is never framed, by this dashboard or by anybody.
    expect(playContentSecurityPolicy()).toContain("frame-ancestors 'none'");
  });
});

describe("the line to the phone", () => {
  it("tells the app its answers when it has started and they are here, whichever comes first", () => {
    const first = standingPhone();
    first.say({ type: "hello" });
    expect(first.told()).toEqual([]);
    first.phone.bring(ANSWERS);
    expect(first.told()).toEqual([
      { channel: "questify.preview.1", type: "answers", answers: ANSWERS },
    ]);

    const second = standingPhone();
    second.phone.bring(ANSWERS);
    expect(second.told()).toEqual([]);
    second.say({ type: "hello" });
    expect(second.told()).toHaveLength(1);
  });

  it("tells it every change", () => {
    const { phone, say, told } = standingPhone();
    phone.bring(ANSWERS);
    say({ type: "hello" });
    phone.bring({ "/v1/me": { player: "changed" } });
    expect(told().at(-1)).toMatchObject({ answers: { "/v1/me": { player: "changed" } } });
    expect(told()).toHaveLength(2);
  });

  it("listens to its own frame alone, and only to words it knows", () => {
    const { phone, say, speak } = standingPhone();
    phone.bring(ANSWERS);
    say({ type: "ready" }, { postMessage: () => undefined });
    say({ type: "ready" }, null);
    speak({ type: "ready" });
    speak({ channel: "questify.preview.1", type: "act", method: "POST" });
    speak("ready");
    expect(phone.now().line).toBe("starting");
    say({ type: "ready" });
    expect(phone.now().line).toBe("ready");
  });

  it("hears nobody while there is no frame", () => {
    const { phone, say } = standingPhone();
    phone.stand(null);
    say({ type: "ready" }, undefined);
    say({ type: "ready" }, null);
    expect(phone.now().line).toBe("starting");
  });

  it("stops listening when the page leaves", () => {
    const { stop, listeners } = standingPhone();
    stop();
    expect(listeners.size).toBe(0);
  });

  it("follows the phone to where it stands, and passes on the language chosen in it", () => {
    const { phone, say, spoke } = standingPhone();
    const seen = vi.fn();
    const leave = phone.subscribe(seen);
    say({ type: "at", screen: "rewards" });
    expect(phone.now().screen).toBe("rewards");
    expect(seen).toHaveBeenCalledTimes(1);
    say({ type: "language", language: "ar" });
    expect(spoke).toHaveBeenCalledExactlyOnceWith("ar");
    leave();
    say({ type: "at", screen: "other" });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("keeps the last wish and the celebration until the app has drawn itself, and asks each once", () => {
    const { phone, say, told } = standingPhone();
    phone.bring(ANSWERS);
    phone.open({ screen: "quests" });
    phone.celebrate();
    phone.open({ screen: "ranking" });
    phone.celebrate();
    expect(told()).toEqual([]);
    say({ type: "ready" });
    expect(told()).toMatchObject([
      { type: "open", place: { screen: "ranking" } },
      { type: "celebrate" },
    ]);
    say({ type: "ready" });
    expect(told()).toHaveLength(2);
    phone.open({ screen: "home" });
    phone.celebrate();
    expect(told()).toHaveLength(4);
  });

  it("is never sent to a screen that the event has switched off", () => {
    const { phone, say, told } = standingPhone();
    phone.bring(ANSWERS);
    phone.open({ screen: "agenda" });
    say({ type: "ready" });
    expect(told()).toEqual([]);
    phone.open({ screen: "agenda" });
    phone.open({ screen: "ranking" });
    expect(told()).toMatchObject([{ type: "open", place: { screen: "ranking" } }]);
    phone.bring({ "/v1/me": { player: null } });
    phone.open({ screen: "ranking" });
    expect(told()).toHaveLength(1);
  });

  it("comes back to its place when it starts again in the other language", () => {
    const { phone, say, told } = standingPhone();
    phone.bring(ANSWERS);
    say({ type: "ready" });
    say({ type: "at", screen: "rewards" });
    const next = newFrame();
    phone.stand(null);
    phone.stand(next);
    expect(phone.now()).toEqual({ line: "starting", screen: "home" });
    say({ type: "hello" }, next.contentWindow);
    say({ type: "ready" }, next.contentWindow);
    expect(told(next)).toMatchObject([
      { type: "answers" },
      { type: "open", place: { screen: "rewards" } },
    ]);
  });

  it("comes back to the quest it was sent to, and to no place it never named", () => {
    const place = { screen: "quests", questId: EVENT } as const;
    const { phone, say, told } = standingPhone();
    phone.bring(ANSWERS);
    say({ type: "ready" });
    phone.open(place);
    say({ type: "at", screen: "quests" });
    const second = newFrame();
    phone.stand(null);
    phone.stand(second);
    say({ type: "ready" }, second.contentWindow);
    expect(told(second)).toMatchObject([{ type: "open", place }]);
    say({ type: "at", screen: "other" }, second.contentWindow);
    const third = newFrame();
    phone.stand(null);
    phone.stand(third);
    say({ type: "ready" }, third.contentWindow);
    expect(told(third)).toEqual([]);
  });
});

describe("a phone that does not start", () => {
  const { start, speak, draw } = PATIENCE_MS;

  it("has failed when it had all it needs and drew nothing in time, and recovers when it comes after all", () => {
    const { phone, say } = standingPhone();
    phone.bring(ANSWERS);
    vi.advanceTimersByTime(start - 1);
    expect(phone.now().line).toBe("starting");
    vi.advanceTimersByTime(1);
    expect(phone.now().line).toBe("failed");
    say({ type: "ready" });
    expect(phone.now().line).toBe("ready");
  });

  it("has failed soon after its page loaded without a word, as when nobody could be reached", () => {
    const { phone } = standingPhone();
    phone.bring(ANSWERS);
    phone.loaded();
    vi.advanceTimersByTime(speak - 1);
    expect(phone.now().line).toBe("starting");
    vi.advanceTimersByTime(1);
    expect(phone.now().line).toBe("failed");
  });

  it("has its whole time in one piece: an early first word neither shortens nor lengthens it", () => {
    const { phone, say } = standingPhone();
    phone.bring(ANSWERS);
    vi.advanceTimersByTime(1000);
    say({ type: "hello" });
    phone.loaded();
    vi.advanceTimersByTime(start - 1001);
    expect(phone.now().line).toBe("starting");
    vi.advanceTimersByTime(1);
    expect(phone.now().line).toBe("failed");
  });

  it("has time to draw after its first word, however late that came", () => {
    const { phone, say } = standingPhone();
    phone.bring(ANSWERS);
    vi.advanceTimersByTime(start - 1);
    say({ type: "hello" });
    phone.loaded();
    vi.advanceTimersByTime(draw - 1);
    expect(phone.now().line).toBe("starting");
    vi.advanceTimersByTime(1);
    expect(phone.now().line).toBe("failed");
  });

  it("is not blamed while the reads are on the way or it is not on the page", () => {
    const { phone } = standingPhone();
    phone.loaded();
    vi.advanceTimersByTime(start * 3);
    expect(phone.now().line).toBe("starting");
    phone.stand(null);
    phone.bring(ANSWERS);
    vi.advanceTimersByTime(start * 3);
    expect(phone.now().line).toBe("starting");
  });

  it("gets its whole time again when it is started again, and loses none of it to an edit", () => {
    const { phone } = standingPhone();
    phone.bring(ANSWERS);
    phone.loaded();
    vi.advanceTimersByTime(speak);
    expect(phone.now().line).toBe("failed");
    phone.stand(null);
    phone.stand(newFrame());
    expect(phone.now().line).toBe("starting");
    vi.advanceTimersByTime(start / 2);
    phone.bring({ ...ANSWERS });
    vi.advanceTimersByTime(start / 2 - 1);
    expect(phone.now().line).toBe("starting");
    vi.advanceTimersByTime(1);
    expect(phone.now().line).toBe("failed");
  });

  it("never fails once it is ready", () => {
    const { phone, say } = standingPhone();
    phone.bring(ANSWERS);
    say({ type: "hello" });
    say({ type: "ready" });
    phone.loaded();
    vi.advanceTimersByTime(start * 3);
    expect(phone.now().line).toBe("ready");
  });
});
