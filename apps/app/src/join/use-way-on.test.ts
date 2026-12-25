import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock, router, screen } from "#src/testing/screen.ts";
import type { Door } from "#src/join/door.ts";
import type { Joined } from "#src/join/door-view.ts";
import type { JoinedShow } from "#src/join/use-joined.ts";
import { runHook } from "#src/testing/run-hook.ts";

const phone = vi.hoisted(() => ({
  /** This phone has not told the story yet. */
  due: true,
  /** Nothing is left to ask about notifications. */
  answered: true,
  followWithStory: vi.fn(),
  goIn: vi.fn(),
}));
vi.mock("#src/motion/timing.ts", async () => ({
  beat: (await import("@questify/shared")).EXPEDITION.motion,
}));
vi.mock("#src/join/use-joined.ts", () => ({
  letIn: (joined?: Joined) => joined?.status === "active" && !joined.alreadyMember,
}));
vi.mock("#src/onboarding/open-joined.ts", () => ({
  storyDue: async () => phone.due,
  followWithStory: phone.followWithStory,
  goIn: phone.goIn,
}));
vi.mock("#src/push/PushExplainer.tsx", () => ({
  useJoinExplainer: (joined: boolean) => ({ settled: joined && phone.answered }),
}));

const { useWayOn } = await import("#src/join/use-way-on.ts");
const { beat } = await import("#src/motion/timing.ts");

const JOINED: Joined = {
  kind: "joined",
  eventId: "e",
  status: "active",
  alreadyMember: false,
  welcome: 0,
  waitlisted: false,
};
const shown = { settled: true } as JoinedShow;
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);

type Case = Readonly<{
  kind?: Door["kind"];
  joined?: Joined | undefined;
  show?: JoinedShow;
  byHand?: boolean;
}>;
const at = (given: Case = {}) => {
  const { kind = "code", show = shown, byHand = false } = given;
  const joined = "joined" in given ? given.joined : JOINED;
  return runHook(() => useWayOn({ kind } as Door, joined, show, { eventId: "e", byHand }));
};

beforeEach(() => {
  vi.clearAllMocks();
  holdClock();
  screen.shown();
  Object.assign(phone, { due: true, answered: true });
});
afterEach(() => vi.useRealTimers());

describe("the way on from the open gate", () => {
  it("lets the story follow by itself, once, after the gate stood there as long as one of its cards", async () => {
    const hook = await at();
    await hook.does(passes(beat.story - 1));
    expect(phone.followWithStory).not.toHaveBeenCalled();
    await hook.does(passes(1));
    await hook.does(passes(beat.story * 3));
    expect(phone.followWithStory).toHaveBeenCalledExactlyOnceWith("e");
    expect(phone.goIn).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("leads into the event at any moment, and no story follows that", async () => {
    const hook = await at();
    await hook.does(() => hook.now().go());
    await hook.does(passes(beat.story * 3));
    expect(phone.goIn).toHaveBeenCalledExactlyOnceWith("e");
    expect(phone.followWithStory).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("goes nowhere by itself on a phone that has told the story, for a member, or for one who still waits", async () => {
    const stays = async (given?: Case) => {
      const hook = await at(given);
      await hook.does(passes(beat.story * 3));
      expect(phone.followWithStory).not.toHaveBeenCalled();
      expect(phone.goIn).not.toHaveBeenCalled();
      expect(router.replace).not.toHaveBeenCalled();
      await hook.leaves();
    };
    await stays({ joined: { ...JOINED, alreadyMember: true } });
    await stays({ joined: { ...JOINED, status: "pending" } });
    await stays({ joined: undefined });
    await stays({ kind: "rehearsal" });
    phone.due = false;
    await stays();
  });

  it("waits for the end of the show and for the answer about notifications, then gives the gate its time", async () => {
    phone.answered = false;
    const hook = await at();
    await hook.does(passes(beat.story * 3));
    expect(phone.followWithStory).not.toHaveBeenCalled();
    phone.answered = true;
    await hook.draws();
    await hook.does(passes(beat.story - 1));
    expect(phone.followWithStory).not.toHaveBeenCalled();
    await hook.does(passes(1));
    expect(phone.followWithStory).toHaveBeenCalledOnce();
    await hook.leaves();
  });

  it("holds a tap until the question is answered", async () => {
    phone.answered = false;
    const hook = await at();
    await hook.does(() => hook.now().go());
    expect(hook.now().busy).toBe(true);
    expect(phone.goIn).not.toHaveBeenCalled();
    phone.answered = true;
    await hook.draws();
    expect(phone.goIn).toHaveBeenCalledExactlyOnceWith("e");
    await hook.leaves();
  });

  it("stays while another page lies over it", async () => {
    const hook = await at();
    await hook.does(screen.covered);
    await hook.does(passes(beat.story * 3));
    expect(phone.followWithStory).not.toHaveBeenCalled();
    await hook.does(screen.shown);
    await hook.does(passes(beat.story));
    expect(phone.followWithStory).toHaveBeenCalledOnce();
    await hook.leaves();
  });

  it("gives a phone without motion a button for the story instead", async () => {
    const hook = await at({ byHand: true });
    await hook.does(passes(beat.story * 3));
    expect(phone.followWithStory).not.toHaveBeenCalled();
    await hook.does(() => hook.now().next?.());
    expect(phone.followWithStory).toHaveBeenCalledExactlyOnceWith("e");
    await hook.leaves();
    phone.due = false;
    const told = await at({ byHand: true });
    expect(told.now().next).toBeUndefined();
    await told.leaves();
  });

  it("opens the event of a rehearsal as on any other day", async () => {
    const hook = await at({ kind: "rehearsal" });
    await hook.does(() => hook.now().go());
    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/event/e");
    expect(phone.goIn).not.toHaveBeenCalled();
    await hook.leaves();
  });
});
