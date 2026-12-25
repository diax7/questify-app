import { beforeEach, describe, expect, it } from "vitest";
import { NOBODY_ANSWERS, mode, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { runHook } from "#src/testing/run-hook.ts";

const { useStationSend } = await import("#src/operator/use-station-send.ts");

const COFFEE = { questId: "coffee", title: { ar: null, en: "Coffee" } };
const player = { username: "noura", avatar: "fox", fullName: null };
const COUNTED = { result: "completed", points: 50, player };

/** What the page is told about one scan; `then` is what follows once that stands on the screen. */
async function scanned(answer: ReturnType<typeof answered>, again = false) {
  server.says = () => answer;
  const hook = await runHook(() => useStationSend(COFFEE));
  const reply = await hook.now()("code", "key", again);
  await hook.leaves();
  const before = mode.stations.counted.mock.calls.length;
  if (reply.kind === "shown") reply.after?.();
  return { reply, before };
}

beforeEach(newEvening);

describe("today's count at a station (FR-923)", () => {
  it("goes up by one with a counted scan, and not before its green answer stands there", async () => {
    const { reply, before } = await scanned(answered(COUNTED));
    expect(reply).toMatchObject({ kind: "shown", shown: { look: "green", player } });
    expect(before).toBe(0);
    expect(mode.stations.counted.mock.calls).toEqual([["coffee"]]);
    expect(mode.stations.refresh).not.toHaveBeenCalled();
  });

  it("is the server's for a scan that went out again: it may have been counted the first time", async () => {
    await scanned(answered({ ...COUNTED, replayed: true }), true);
    expect(mode.stations.counted).not.toHaveBeenCalled();
    expect(mode.stations.refresh).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["nobody answered", NOBODY_ANSWERS],
    ["the server said no to the call", refused(429, "rate_limited")],
    ["it was done before", answered({ result: "already_completed", player })],
    ["the code was turned away", answered({ result: "refused", reason: "old_code" })],
  ])("stays as it is when %s", async (_why, answer) => {
    await scanned(answer);
    await scanned(answer, true);
    expect(mode.stations.counted).not.toHaveBeenCalled();
    expect(mode.stations.refresh).not.toHaveBeenCalled();
  });

  it.each([
    ["before anybody looked at the scan, whose key stays", "legal_acceptance_required", true],
    ["to the scan itself", "outside_quests", false],
  ])("tells the scanner of a no that was said %s", async (_when, code, open) => {
    const { reply } = await scanned(refused(403, code));
    expect(reply).toEqual({ kind: "refused", why: "Error", open });
  });

  it("stays as it is in practice: nothing is saved there", async () => {
    mode.practice = true;
    const { reply } = await scanned(answered({ ...COUNTED, practice: true }));
    expect(server.sent(/scan\/practice$/)).toHaveLength(1);
    expect(reply).toMatchObject({ kind: "shown", shown: { look: "green" } });
    expect(mode.stations.counted).not.toHaveBeenCalled();
  });
});

describe("the people an operator has just scanned", () => {
  it("are kept for an award by hand, whatever their scan came to", async () => {
    await scanned(answered({ result: "already_completed", player }));
    expect(mode.met).toHaveBeenCalledWith(player);
    mode.met.mockReset();
    await scanned(NOBODY_ANSWERS);
    expect(mode.met).not.toHaveBeenCalled();
  });
});
