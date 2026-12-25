import { beforeEach, describe, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({
  playAnswer: vi.fn(async () => undefined),
  workAloud: vi.fn(async () => undefined),
  vibrate: vi.fn(),
  impactAsync: vi.fn(async () => undefined),
  notificationAsync: vi.fn(async () => undefined),
  stored: null as string | null,
}));
vi.mock("react-native", () => ({ Vibration: { vibrate: phone.vibrate } }));
vi.mock("#src/platform/tone.ts", () => ({
  playTone: vi.fn(),
  playAnswer: phone.playAnswer,
  workAloud: phone.workAloud,
}));
vi.mock("#src/platform/haptics.ts", () => ({
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
  impactAsync: phone.impactAsync,
  notificationAsync: phone.notificationAsync,
}));
const store = vi.hoisted(() => ({
  getItem: async () => phone.stored,
  setItem: vi.fn(async (_key: string, value: string) => {
    phone.stored = value;
  }),
}));
vi.mock("#src/api/app-session.ts", () => ({ keyValueStore: store }));

const { feel, operatorSounds, startWork } = await import("#src/operator/feel.ts");

beforeEach(() => {
  operatorSounds.change(store, true);
  vi.clearAllMocks();
});

describe("what an operator hears and feels", () => {
  it("gives every answer its own tone and buzz", () => {
    feel("green");
    feel("orange");
    feel("red");
    expect(phone.playAnswer.mock.calls).toEqual([["pass"], ["warn"], ["error"]]);
    expect(phone.notificationAsync.mock.calls).toEqual([["success"], ["warning"], ["error"]]);
    expect(phone.vibrate).not.toHaveBeenCalled();
  });

  it("answers a read code with a light tap and no sound: a tone is an answer and nothing else", () => {
    feel("read");
    expect(phone.impactAsync).toHaveBeenCalledExactlyOnceWith("light");
    expect(phone.playAnswer).not.toHaveBeenCalled();
  });

  it("tells no answer from a refusal by one long buzz", () => {
    feel("lost");
    expect(phone.playAnswer).toHaveBeenCalledExactlyOnceWith("error");
    expect(phone.vibrate).toHaveBeenCalledExactlyOnceWith(600);
    expect(phone.notificationAsync).not.toHaveBeenCalled();
  });

  it("still buzzes with the sound off, and never throws when the phone cannot buzz", async () => {
    operatorSounds.change(store, false);
    phone.notificationAsync.mockRejectedValueOnce(new Error("no motor"));
    expect(() => feel("green")).not.toThrow();
    await Promise.resolve();
    expect(phone.playAnswer).not.toHaveBeenCalled();
    expect(phone.notificationAsync).toHaveBeenCalledTimes(1);
  });
});

describe("the operator's sound switch", () => {
  it("is on for whoever never touched it, and stays off for whoever turned it off", async () => {
    phone.stored = null;
    startWork();
    await vi.waitFor(() => expect(operatorSounds.enabled()).toBe(true));
    phone.stored = "0";
    startWork();
    await vi.waitFor(() => expect(operatorSounds.enabled()).toBe(false));
  });

  it("is kept apart from the player's, and rings as a counted scan when it is turned on", () => {
    operatorSounds.change(store, false);
    operatorSounds.change(store, true);
    expect(store.setItem).toHaveBeenLastCalledWith("questify.operatorSounds", "1");
    expect(phone.playAnswer).toHaveBeenCalledExactlyOnceWith("pass");
  });
});

describe("work", () => {
  it("lets the answers ring on a silent phone, and gives the phone back on leaving", () => {
    const stop = startWork();
    expect(phone.workAloud).toHaveBeenLastCalledWith(true, ["pass", "warn", "error"]);
    stop();
    expect(phone.workAloud).toHaveBeenLastCalledWith(false, ["pass", "warn", "error"]);
  });
});
