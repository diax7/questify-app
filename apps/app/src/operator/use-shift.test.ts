import { beforeEach, describe, expect, it } from "vitest";
import { NOBODY_ANSWERS, kept, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { router, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { OWNER_KEY } from "#src/api/session.ts";
import { SHIFTS_KEY } from "#src/operator/kept-shift.ts";

const { useShift } = await import("#src/operator/use-shift.ts");

const EVENT = {
  eventId: "event",
  name: { ar: "الفانوس", en: "Lantern" },
  statusNow: "live",
  timezone: "Asia/Riyadh",
  abilities: ["scan_quests"],
  canPlay: false,
  questIds: [],
  enrollmentStatus: null,
};
const COFFEE = { questId: "coffee", title: { ar: "القهوة", en: "Coffee" } };
const LANTERN = { questId: "lantern", title: { ar: "الفانوس", en: "Lantern" } };

/** What this phone kept of the last shift, for the person signed in. */
const keptBook = () => JSON.parse(kept.get(SHIFTS_KEY) ?? "null")?.shifts?.event?.shift ?? null;
const lastShift = (shift: object) =>
  kept.set(SHIFTS_KEY, JSON.stringify({ owner: "me", shifts: { event: { at: 1, shift } } }));

beforeEach(() => {
  newEvening();
  router.replace.mockReset();
  kept.set(OWNER_KEY, "me");
});

describe("the shift on this phone (PG-32)", () => {
  it("opens with the last event and station while nobody answers", async () => {
    lastShift({ event: EVENT, station: COFFEE });
    server.says = () => NOBODY_ANSWERS;
    const hook = await runHook(() => useShift("event"));
    expect(hook.now()).toMatchObject({ event: EVENT, station: COFFEE, failed: false });
    expect(router.replace).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("takes the server's answer in its place, and keeps it for the next time", async () => {
    lastShift({ event: EVENT, station: COFFEE });
    const now = { ...EVENT, abilities: ["hand_over"] };
    server.says = () => answered({ events: [now] });
    const hook = await runHook(() => useShift("event"));
    expect(hook.now()).toMatchObject({ event: now, station: COFFEE });
    await hook.does(() => hook.now().pickStation(LANTERN));
    expect(hook.now().station).toEqual(LANTERN);
    expect(keptBook()).toEqual({ event: now, station: LANTERN });
    await hook.leaves();
  });

  it("says that it could not be read only when the phone has nothing, and reads again on return", async () => {
    server.says = () => NOBODY_ANSWERS;
    const hook = await runHook(() => useShift("event"));
    expect(hook.now()).toMatchObject({ event: undefined, failed: true });
    server.says = () => answered({ events: [EVENT] });
    await hook.does(screen.away);
    await hook.does(screen.back);
    expect(hook.now()).toMatchObject({ event: EVENT, failed: false });
    await hook.leaves();
  });
});

describe("someone who does not work here any more (FR-905)", () => {
  it("leaves with a note, and the phone forgets the shift", async () => {
    lastShift({ event: EVENT, station: COFFEE });
    server.says = () => answered({ events: [{ ...EVENT, eventId: "another" }] });
    const hook = await runHook(() => useShift("event"));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: "/home",
      params: { notice: "operatorRemoved" },
    });
    expect(keptBook()).toBeNull();
    await hook.leaves();
  });

  it("stays when the server only had a bad moment", async () => {
    lastShift({ event: EVENT, station: COFFEE });
    server.says = () => refused(503, "unavailable");
    const hook = await runHook(() => useShift("event"));
    expect(hook.now().event).toEqual(EVENT);
    expect(router.replace).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("goes back to the start when nobody is signed in", async () => {
    server.says = () => ({ kind: "signed_out" });
    const hook = await runHook(() => useShift("event"));
    expect(router.replace).toHaveBeenCalledWith("/home");
    await hook.leaves();
  });
});
