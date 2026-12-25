import { describe, expect, it, vi } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import { canLeave, leaveEvent } from "#src/event/leave.ts";

const EVENT = "11111111-2222-4333-8444-555555555555";
const HELD = { ar: "عضويتك موقوفة.", en: "Your membership is suspended." };

const answering = (answer: unknown) => ({ request: vi.fn(async () => answer as AuthedResult) });
const refusal = (status: number, message: unknown = null) => ({ kind: "error", status, message });

const may = (status: string, statusNow: string) =>
  canLeave({ status, statusNow } as Parameters<typeof canLeave>[0]);

/** FR-1703: a player leaves an event from its profile, and joining again brings the record back. */
describe("leaving an event", () => {
  it("asks the server once, for this event", async () => {
    const session = answering({ kind: "ok", status: 200, body: {} });
    expect(await leaveEvent(session, EVENT)).toEqual({ kind: "left" });
    expect(session.request.mock.calls).toEqual([
      [{ method: "POST", path: `/v1/events/${EVENT}/leave` }],
    ]);
  });

  it("counts an event the player is no longer in as left", async () => {
    expect(await leaveEvent(answering(refusal(404)), EVENT)).toEqual({ kind: "left" });
  });

  it("gives the server's own reason when it says no, and offers another try for the rest", async () => {
    expect(await leaveEvent(answering(refusal(409, HELD)), EVENT)).toEqual({
      kind: "refused",
      message: HELD,
    });
    for (const answer of [
      refusal(409),
      refusal(500, HELD),
      { kind: "network" },
      { kind: "signed_out" },
    ])
      expect(await leaveEvent(answering(answer), EVENT)).toEqual({ kind: "failed" });
  });

  it("is offered to somebody who plays, until the event is over", () => {
    expect(may("active", "live")).toBe(true);
    expect(may("active", "scheduled")).toBe(true);
    expect(may("active", "ended")).toBe(false);
    expect(may("active", "archived")).toBe(false);
    expect(may("left", "live")).toBe(false);
    expect(may("banned", "live")).toBe(false);
    expect(canLeave(undefined)).toBe(false);
  });
});
