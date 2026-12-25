import { beforeEach, describe, expect, it } from "vitest";
import { NOBODY_ANSWERS, mode, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { router } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";

const { useDoors } = await import("#src/operator/use-door.ts");

/** What an operator is told about the sessions' doors, once the server has answered so. */
async function told(answer: ReturnType<typeof answered>, atDoors = true) {
  server.says = () => answer;
  const hook = await runHook(() => useDoors(atDoors));
  const { data, failed } = hook.now();
  await hook.leaves();
  return { data, failed };
}

beforeEach(newEvening);

describe("the sessions' doors (FR-1791)", () => {
  it("are none, in words, while the agenda is off", async () => {
    const { data } = await told(refused(403, "feature_off"));
    expect(data).toEqual({ off: "door.off", sessions: [] });
  });

  it("say in the server's words why this operator has none", async () => {
    const words = { ar: "ليس ضمن ما أُسند إليك", en: "This isn't assigned to you." };
    const { data, failed } = await told(refused(403, "outside_station", {}, words));
    expect(data).toEqual({ off: words.en, sessions: [] });
    expect(failed).toBe(false);
  });

  it("are a failed read without an answer, never an empty evening", async () => {
    expect(await told(NOBODY_ANSWERS)).toEqual({ data: null, failed: true });
    expect(await told(refused(500, "internal"))).toEqual({ data: null, failed: true });
  });

  it("are kept for the page that is opened next, which then knows its name at once", async () => {
    const clay = {
      id: "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f",
      kind: "workshop",
      title: { ar: null, en: "Clay" },
      startsAt: "2030-11-01T07:00:00.000Z",
      endsAt: "2030-11-01T08:00:00.000Z",
      access: "registration",
      walkIns: false,
      points: 0,
    };
    const { data } = await told(answered({ sessions: [clay] }));
    expect(data?.sessions).toHaveLength(1);
    expect(mode.doors.current).toEqual(data?.sessions);
    await told(NOBODY_ANSWERS);
    expect(mode.doors.current).toHaveLength(1);
  });

  it("are not asked for by someone who stands at none", async () => {
    expect((await told(refused(403, "outside_station"), false)).data?.sessions).toEqual([]);
    expect(server.asked).toEqual([]);
  });

  it("lead someone who does not work here any more out of operator mode (FR-905)", async () => {
    router.replace.mockReset();
    await told(refused(403, "not_operator"));
    expect(mode.removed).toHaveBeenCalled();
    await told({ kind: "signed_out" });
    expect(router.replace).toHaveBeenCalledWith("/home");
  });
});
