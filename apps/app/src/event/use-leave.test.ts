import { router } from "#src/testing/screen.ts";
import { alerts, answers } from "#src/testing/own-player.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLeave } from "#src/event/use-leave.ts";
import type { LeaveOutcome } from "#src/event/leave.ts";

const phone = vi.hoisted(() => ({
  outcome: { kind: "left" } as unknown,
  asked: 0,
  forgot: [] as string[],
}));
vi.mock("#src/event/leave.ts", () => ({
  leaveEvent: async () => {
    phone.asked += 1;
    return phone.outcome as LeaveOutcome;
  },
}));
vi.mock("#src/event/launch.ts", () => ({
  forget: async (_store: unknown, eventId: string) => void phone.forgot.push(eventId),
}));

/** Somebody who presses "Leave this event" and says yes. */
async function leaves(outcome: LeaveOutcome) {
  phone.outcome = outcome;
  const row = await runHook(() => useLeave("lantern", "Lantern night"));
  await row.does(() => row.now().ask());
  return { ...row, says: (label: string) => row.does(() => answers(label)) };
}
const buttons = () => alerts.mock.lastCall?.[2]?.map(({ text }) => text);

beforeEach(() => {
  alerts.mockClear();
  router.replace.mockClear();
  Object.assign(phone, { asked: 0, forgot: [] });
});

describe("leaving an event", () => {
  it("is asked once, and then the phone forgets the event and goes home", async () => {
    const row = await leaves({ kind: "left" });
    expect(alerts).toHaveBeenCalledExactlyOnceWith("me.leaveTitle", "me.leaveBody", [
      expect.objectContaining({ text: "common.cancel" }),
      expect.objectContaining({ text: "me.leave", style: "destructive" }),
    ]);
    expect(phone.asked).toBe(0);
    await row.says("me.leave");
    expect(phone.forgot).toEqual(["lantern"]);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/home");
    expect(row.now().leaving).toBe(false);
    await row.leaves();
  });

  it("changes nothing on the phone without the server's yes, and can be tried again", async () => {
    const row = await leaves({ kind: "failed" });
    await row.says("me.leave");
    expect(alerts.mock.lastCall?.slice(0, 2)).toEqual(["me.leaveFailed", undefined]);
    expect(phone.forgot).toEqual([]);
    expect(router.replace).not.toHaveBeenCalled();
    phone.outcome = { kind: "left" };
    await row.says("common.retry");
    expect(phone.forgot).toEqual(["lantern"]);
    await row.leaves();
  });

  it("is refused in the server's own words, and not offered again", async () => {
    const row = await leaves({ kind: "refused", message: { ar: "موقوف", en: "Suspended" } });
    await row.says("me.leave");
    expect(alerts.mock.lastCall?.slice(0, 2)).toEqual(["me.leaveFailed", "Suspended"]);
    expect(buttons()).toEqual(["common.cancel"]);
    await row.leaves();
  });
});
