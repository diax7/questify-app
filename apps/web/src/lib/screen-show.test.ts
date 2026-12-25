import { describe, expect, it } from "vitest";
import type { RunningScene } from "#src/lib/big-screen.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { RELOAD_MS, STALE_MS } from "#src/lib/screen-life.ts";
import {
  ASIDE_MS,
  FIRST_SHOW,
  SCENE_MS,
  SCENE_POLL_MS,
  SLOWED_MS,
  ShowRunner,
  aheadOf,
  type Show,
} from "#src/lib/screen-show.ts";

const ok = (body: object): PostResult => ({ ok: true, body, status: 200 });
const OFFLINE: PostResult = { ok: false, body: undefined, status: 0 };
const BROKEN: PostResult = { ok: false, body: { code: "internal" }, status: 500 };
const REFUSED: PostResult = { ok: false, body: { code: "not_found" }, status: 404 };
const SLOW: PostResult = { ok: false, body: { code: "too_many_attempts" }, status: 429 };
const UNPAIRED: PostResult = { ok: false, body: { code: "device_unpaired" }, status: 401 };

const rows = (...usernames: readonly string[]) =>
  usernames.map((username, index) => ({ place: index + 1, username, avatar: "fox", score: 9 }));
const STARTS = "2026-12-24T20:00:00.000Z";
const HOURS = 3 * 3_600_000;
const FULL: Readonly<Record<RunningScene, PostResult>> = {
  ranking: ok({ shut: null, rows: rows("sara", "omar") }),
  join: ok({ shut: null, code: "LANTERN" }),
  community: ok({ shut: null, goal: { target: 10, progress: 4 } }),
  poll: ok({ shut: null, poll: { title: { en: "Pick" }, voters: 1, options: null } }),
  photo: ok({ shut: null, photos: [{ mediaId: "a", url: "https://m.test/a" }] }),
  sponsors: ok({ shut: null, sponsors: [{ name: { en: "Najd" }, tier: "gold", logo: null }] }),
  finale: ok({ shut: null, finale: { phase: "countdown", startsAt: STARTS } }),
  cheers: ok({ shut: null, cheers: { endsAt: STARTS, totals: {}, recent: [] } }),
};
const EMPTY = ok({ shut: "feature_off" });

type Reads = Readonly<{ scene: RunningScene; at: number }>;

/** Lets every answer that is already here arrive. */
const settle = async (): Promise<void> => {
  for (let round = 0; round < 40; round += 1) {
    await Promise.resolve();
  }
};

/** The most reads that fell in any one minute. */
const busiest = (reads: readonly Reads[]): number =>
  Math.max(
    ...reads.map(
      (from) => reads.filter((one) => one.at >= from.at && one.at < from.at + 60_000).length,
    ),
  );

/** A big screen on a clock the test moves, over answers the test may change at any time. */
function stage(first: Partial<Record<RunningScene, PostResult>> = {}) {
  let now = 0;
  /** How much the device's clock was put on or back. Timers do not go by it. */
  let moved = 0;
  let timers: Readonly<{ act: () => void; at: number }>[] = [];
  const answers: Record<RunningScene, PostResult> = { ...FULL, ...first };
  const reads: Reads[] = [];
  const calls = { unpaired: 0, reloads: 0 };
  let show: Show = FIRST_SHOW;
  const opened: Show["open"][] = [];
  let hold: Promise<void> | undefined;
  const runner = new ShowRunner({
    read: async (scene) => {
      reads.push({ scene, at: now });
      await hold;
      return answers[scene];
    },
    now: () => now + moved,
    later: (act, ms) => {
      const timer = { act, at: now + ms };
      timers.push(timer);
      return () => {
        timers = timers.filter((one) => one !== timer);
      };
    },
    onShow: (next) => {
      if (next.open !== show.open) {
        opened.push(next.open);
      }
      show = next;
    },
    onUnpaired: () => {
      calls.unpaired += 1;
    },
    reload: () => {
      calls.reloads += 1;
    },
  });
  /** Moves the clock, running every timer that comes due on the way. */
  const pass = async (ms: number) => {
    const until = now + ms;
    for (;;) {
      await settle();
      const due = timers.filter((one) => one.at <= until).toSorted((a, b) => a.at - b.at)[0];
      if (due === undefined) {
        break;
      }
      timers = timers.filter((one) => one !== due);
      now = Math.max(now, due.at);
      due.act();
    }
    now = until;
    await settle();
  };
  return {
    runner,
    answers,
    reads,
    calls,
    pass,
    settle,
    show: () => show,
    /** Every change of the open scene so far. */
    opened,
    now: () => now,
    moveClock: (ms: number) => {
      moved += ms;
    },
    timers: () => timers.length,
    /** The scenes the screen shows over the next `turns` turns. */
    turns: async (turns: number) => {
      const seen: (RunningScene | undefined)[] = [];
      await settle();
      for (let turn = 0; turn < turns; turn += 1) {
        seen.push(show.open);
        await pass(SCENE_MS);
      }
      return seen;
    },
    /** Every read waits until the returned function is called. */
    stall: () => {
      let release: (() => void) | undefined;
      hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      return () => {
        hold = undefined;
        release?.();
      };
    },
  };
}

describe("the scenes a screen looks at next", () => {
  const scenes: readonly RunningScene[] = ["ranking", "join", "poll"];

  it("follows the picked order, wraps, and leaves out one set aside", () => {
    expect(aheadOf(scenes, "ranking", {}, 0)).toEqual(["join", "poll"]);
    expect(aheadOf(scenes, "poll", {}, 0)).toEqual(["ranking", "join"]);
    expect(aheadOf(scenes, "ranking", { join: 5000 }, 4999)).toEqual(["poll"]);
    expect(aheadOf(scenes, "ranking", { join: 5000 }, 5000)).toEqual(["join", "poll"]);
    expect(aheadOf(scenes, "ranking", { join: 5000 }, 5000 - HOURS)).toEqual(["join", "poll"]);
    expect(aheadOf(["poll"], "poll", {}, 0)).toEqual([]);
  });

  it("starts at the top with no scene up, or one that left the list", () => {
    expect(aheadOf(scenes, undefined, {}, 0)).toEqual(["ranking", "join", "poll"]);
    expect(aheadOf(scenes, "cheers", {}, 0)).toEqual(["ranking", "join", "poll"]);
  });

  it("looks at the one that waited longest when all are set aside and none is up", () => {
    const aside = { ranking: 900, join: 300, poll: 600 };
    expect(aheadOf(scenes, undefined, aside, 0)).toEqual(["join"]);
    expect(aheadOf(scenes, "ranking", aside, 0)).toEqual([]);
  });
});

describe("the rotation (T-504, ADR-855)", () => {
  it("opens the first scene with its answer here, and gives each scene 15 seconds", async () => {
    const run = stage();
    run.runner.run(["ranking", "join", "sponsors"]);
    expect(run.show().open).toBeUndefined();
    await run.settle();
    expect(run.show()).toMatchObject({ open: "ranking", kept: { ranking: { at: 0 } } });
    expect(await run.turns(4)).toEqual(["ranking", "join", "sponsors", "ranking"]);
  });

  it("never puts a scene up before it has an answer with something to show (CP18)", async () => {
    const run = stage({ community: EMPTY, poll: EMPTY });
    run.runner.run(["ranking", "community", "poll", "join"]);
    for (let second = 0; second < 90; second += 1) {
      await run.pass(1000);
      const { open, kept } = run.show();
      expect(["ranking", "join"]).toContain(open);
      expect(open !== undefined && kept[open]).toBeTruthy();
    }
  });

  it("passes by empty scenes in the same moment, not one after another", async () => {
    const run = stage({ join: EMPTY, community: EMPTY, poll: EMPTY });
    run.runner.run(["ranking", "join", "community", "poll", "sponsors"]);
    await run.pass(SCENE_MS);
    expect(run.show().open).toBe("sponsors");
  });

  it("shows a scene again once it has something, within its next turns", async () => {
    const run = stage({ poll: EMPTY });
    run.runner.run(["ranking", "poll"]);
    expect(await run.turns(3)).toEqual(["ranking", "ranking", "ranking"]);
    run.answers.poll = FULL.poll;
    await run.pass(ASIDE_MS + SCENE_MS);
    expect(run.reads.some((read) => read.scene === "poll" && read.at > 45_000)).toBe(true);
    expect(await run.turns(3)).toContain("poll");
  });

  it("leaves a scene the moment it has nothing more to show", async () => {
    const run = stage();
    run.runner.run(["poll", "ranking"]);
    await run.pass(1000);
    run.answers.poll = EMPTY;
    await run.pass(3000);
    expect(run.show().open).toBe("ranking");
  });

  it("shows no scene when none has anything, stays in touch, and takes the first that fills", async () => {
    const run = stage({ ranking: EMPTY, join: EMPTY, poll: EMPTY });
    run.runner.run(["ranking", "join", "poll"]);
    await run.pass(120_000);
    expect(run.show().open).toBeUndefined();
    expect(run.now() - (run.show().freshAt ?? 0)).toBeLessThan(STALE_MS);
    run.answers.join = FULL.join;
    await run.pass(9000);
    expect(run.show().open).toBe("join");
  });

  it("shows no scene and reads nothing when the team picked none", async () => {
    const run = stage();
    run.runner.run([]);
    await run.pass(60_000);
    expect(run.reads).toEqual([]);
    expect(run.show()).toMatchObject({ open: undefined, freshAt: null });
  });

  it("counts a turn every 15 seconds even with one scene, so the picture still drifts", async () => {
    const run = stage();
    run.runner.run(["ranking"]);
    await run.settle();
    const first = run.show().turn;
    await run.pass(SCENE_MS * 4 + 100);
    expect(run.show().turn).toBe(first + 4);
  });
});

describe("a device whose clock is put right while it runs", () => {
  it.each([
    ["back", -HOURS],
    ["on", HOURS],
  ])("goes on with its turns when the clock goes %s by hours", async (_way, ms) => {
    const run = stage({ join: EMPTY });
    run.runner.run(["ranking", "join", "poll"]);
    await run.pass(SCENE_MS + 100);
    expect(run.show().open).toBe("poll");
    run.answers.join = FULL.join;
    run.moveClock(ms);
    await run.pass(SCENE_POLL_MS);
    expect(await run.turns(4)).toEqual(["ranking", "join", "poll", "ranking"]);
  });
});

describe("a list that changes", () => {
  it("turns to a finale or a Cheers moment that runs alone at once", async () => {
    const run = stage();
    run.runner.run(["ranking", "join"]);
    await run.pass(4000);
    run.runner.run(["cheers"]);
    await run.settle();
    expect(run.show().open).toBe("cheers");
    run.runner.run(["ranking", "join"]);
    await run.settle();
    expect(run.show().open).toBe("ranking");
  });

  it("keeps the open scene and its turn when it is still on the list", async () => {
    const run = stage();
    run.runner.run(["ranking", "join"]);
    await run.pass(9000);
    run.runner.run(["ranking", "poll"]);
    await run.pass(5000);
    expect(run.show().open).toBe("ranking");
    await run.pass(1500);
    expect(run.show().open).toBe("poll");
  });

  it("never puts up a scene that left the list while it was being read", async () => {
    const run = stage();
    run.runner.run(["ranking", "join"]);
    await run.pass(SCENE_MS - 1);
    const release = run.stall();
    await run.pass(1);
    expect(run.reads.at(-1)?.scene).toBe("join");
    run.runner.run(["ranking", "poll"]);
    release();
    await run.pass(10);
    expect(run.show().open).not.toBe("join");
    await run.pass(SCENE_MS);
    expect(["ranking", "poll"]).toContain(run.show().open);
  });

  it("reads no scene that left the list, not even in the middle of a round", async () => {
    const run = stage({ join: EMPTY, poll: EMPTY, photo: EMPTY });
    run.runner.run(["ranking", "join", "poll", "photo"]);
    await run.pass(SCENE_MS - 1);
    const release = run.stall();
    await run.pass(1);
    const read = run.reads.length;
    run.runner.run(["cheers"]);
    release();
    await run.pass(10);
    expect(run.reads.slice(read).map((one) => one.scene)).toEqual(["cheers"]);
    // The scene that was up stays until the next one is ready: nothing empty in between.
    expect(run.opened).toEqual(["ranking", "cheers"]);
  });

  it("stops reading when the list empties during a read, and starts again with a new one", async () => {
    const run = stage();
    run.runner.run(["ranking"]);
    await run.pass(2999);
    const release = run.stall();
    await run.pass(1);
    run.runner.run([]);
    release();
    await run.pass(60_000);
    const read = run.reads.length;
    expect(run.show()).toMatchObject({ open: undefined, freshAt: null });
    expect(run.timers()).toBe(0);
    run.runner.run(["poll"]);
    await run.settle();
    expect(run.reads.length).toBe(read + 1);
    expect(run.show().open).toBe("poll");
  });
});

describe("a screen out of touch (CP5)", () => {
  it("keeps the scene up, lets its data grow old, and heals by itself", async () => {
    const run = stage();
    run.runner.run(["ranking", "join", "poll"]);
    await run.pass(6000);
    const last = run.show().freshAt ?? 0;
    for (const scene of ["ranking", "join", "poll"] as const) {
      run.answers[scene] = OFFLINE;
    }
    await run.pass(60_000);
    expect(run.show()).toMatchObject({ open: "ranking", freshAt: last });
    run.answers.ranking = FULL.ranking;
    run.answers.join = FULL.join;
    await run.pass(4000);
    expect(run.now() - (run.show().freshAt ?? 0)).toBeLessThan(4001);
  });

  it("grows old too when reads hang without an answer", async () => {
    const run = stage();
    run.runner.run(["ranking"]);
    await run.pass(2000);
    run.stall();
    await run.pass(STALE_MS);
    expect(run.now() - (run.show().freshAt ?? 0)).toBeGreaterThanOrEqual(STALE_MS);
  });

  it("goes round a scene the server fails on, and keeps showing the others", async () => {
    const run = stage({ join: BROKEN });
    run.runner.run(["ranking", "join", "poll"]);
    await run.pass(SCENE_MS + 3500);
    expect(run.show().open).toBe("poll");
    expect(await run.turns(4)).not.toContain("join");
  });

  it("takes a refusal as an answer: an older server that does not know a scene", async () => {
    const run = stage({ join: REFUSED, sponsors: REFUSED });
    run.runner.run(["join", "sponsors", "poll"]);
    await run.settle();
    expect(run.show().open).toBe("poll");
    run.answers.poll = REFUSED;
    await run.pass(4000);
    expect(run.show()).toMatchObject({ open: undefined, freshAt: run.reads.at(-1)?.at });
    expect(run.show().kept.poll).toBeUndefined();
  });

  it("waits longer after a request to slow down", async () => {
    const run = stage();
    run.runner.run(["ranking"]);
    await run.pass(2000);
    run.answers.ranking = SLOW;
    await run.pass(1000);
    const at = run.reads.at(-1)?.at ?? 0;
    await run.pass(SLOWED_MS - 1);
    expect(run.reads.at(-1)?.at).toBe(at);
    await run.pass(1);
    expect(run.reads.at(-1)?.at).toBe(at + SLOWED_MS);
  });

  it("hands back to pairing once, and reads no more", async () => {
    const run = stage();
    run.runner.run(["ranking"]);
    await run.pass(1000);
    run.answers.ranking = UNPAIRED;
    await run.pass(60_000);
    expect(run.calls.unpaired).toBe(1);
    expect(run.timers()).toBe(0);
  });
});

describe("the server's limit of 40 scene reads a minute", () => {
  it.each([
    ["every scene full", {}],
    [
      "only the first full",
      { join: EMPTY, community: EMPTY, poll: EMPTY, photo: EMPTY, sponsors: EMPTY },
    ],
    [
      "none full",
      { ranking: EMPTY, join: EMPTY, community: EMPTY, poll: EMPTY, photo: EMPTY, sponsors: EMPTY },
    ],
    [
      "none answering",
      {
        ranking: OFFLINE,
        join: OFFLINE,
        community: OFFLINE,
        poll: OFFLINE,
        photo: OFFLINE,
        sponsors: OFFLINE,
      },
    ],
    [
      "all refused",
      {
        ranking: REFUSED,
        join: REFUSED,
        community: REFUSED,
        poll: REFUSED,
        photo: REFUSED,
        sponsors: REFUSED,
      },
    ],
  ] as const)("is never reached with %s", async (_name, answers) => {
    const run = stage(answers);
    run.runner.run(["ranking", "join", "community", "poll", "photo", "sponsors"]);
    await run.pass(10 * 60_000);
    expect(busiest(run.reads)).toBeLessThanOrEqual(36);
  });
});

/** A countdown the server stamped at `served` on its own clock. */
const countdown = (served: number): PostResult =>
  ok({
    shut: null,
    serverNow: new Date(served).toISOString(),
    finale: { phase: "countdown", startsAt: STARTS },
  });
const offsetOf = (show: Show): number | undefined => {
  const answer = show.kept.finale?.answer;
  return answer?.scene === "finale" ? answer.clockOffset : undefined;
};

describe("the server's clock under a countdown", () => {
  it("does not move with an answer that was slow on its way", async () => {
    const run = stage({ finale: countdown(90_000) });
    run.runner.run(["finale"]);
    await run.pass(2999);
    expect(offsetOf(run.show())).toBe(90_000);
    run.answers.finale = countdown(93_000);
    const release = run.stall();
    await run.pass(701);
    release();
    await run.settle();
    expect(run.show().kept.finale?.at).toBe(3700);
    expect(offsetOf(run.show())).toBe(90_000);
  });

  it("moves with a clock that was set", async () => {
    const run = stage({ finale: countdown(90_000) });
    run.runner.run(["finale"]);
    await run.pass(2999);
    run.answers.finale = countdown(33_000);
    await run.pass(1);
    expect(offsetOf(run.show())).toBe(30_000);
  });
});

describe("what outlives a scene", () => {
  it("keeps the last ranking while other scenes are up, so the marks are true when it returns", async () => {
    const run = stage();
    run.runner.run(["ranking", "join"]);
    await run.pass(SCENE_MS + 100);
    expect(run.show().open).toBe("join");
    run.answers.ranking = ok({ shut: null, rows: rows("omar", "sara") });
    await run.pass(SCENE_MS);
    expect(run.show()).toMatchObject({
      open: "ranking",
      board: { marks: { omar: { mark: "up" } }, moment: { kind: "leads", username: "omar" } },
    });
  });

  it("plays the reveal when it sees it happen, and not on a screen that opens later", async () => {
    const waiting = ok({ shut: null, finale: { phase: "waiting", startsAt: STARTS } });
    const revealed = ok({ shut: null, finale: { phase: "reveal", startsAt: STARTS, winners: [] } });
    const seen = stage({ finale: waiting });
    seen.runner.run(["finale"]);
    await seen.pass(5000);
    seen.answers.finale = revealed;
    await seen.pass(3000);
    const { revealedAt } = seen.show();
    expect(revealedAt).toBe(6000);
    await seen.pass(60_000);
    expect(seen.show().revealedAt).toBe(revealedAt);

    const late = stage({ finale: revealed });
    late.runner.run(["finale"]);
    await late.pass(60_000);
    expect(late.show()).toMatchObject({ open: "finale", revealedAt: null });
  });

  it("plays the reveal after a read that hung until it timed out, and never one from minutes ago", async () => {
    const waiting = ok({ shut: null, finale: { phase: "waiting", startsAt: STARTS } });
    const revealed = ok({ shut: null, finale: { phase: "reveal", startsAt: STARTS, winners: [] } });
    const hung = stage({ finale: waiting });
    hung.runner.run(["finale"]);
    await hung.pass(2999);
    hung.answers.finale = OFFLINE;
    const release = hung.stall();
    await hung.pass(8001);
    release();
    await hung.settle();
    hung.answers.finale = revealed;
    await hung.pass(3000);
    expect(hung.show().revealedAt).toBe(14_000);

    const away = stage({ finale: waiting });
    away.runner.run(["finale"]);
    await away.pass(100);
    away.answers.finale = OFFLINE;
    await away.pass(3 * 60_000);
    away.answers.finale = revealed;
    await away.pass(3000);
    expect(away.show()).toMatchObject({ open: "finale", revealedAt: null });
  });

  it("holds one answer a scene and one timer, however long it runs", async () => {
    const run = stage();
    run.runner.run(["ranking", "join", "community", "poll", "photo", "sponsors"]);
    await run.pass(30 * 60_000);
    expect(Object.keys(run.show().kept)).toHaveLength(6);
    expect(run.timers()).toBe(1);
  });

  it("loads itself again after six hours, once, at a change of scene, and not in the finale", async () => {
    const run = stage();
    run.runner.run(["ranking", "join"]);
    await run.pass(RELOAD_MS - SCENE_MS);
    expect(run.calls.reloads).toBe(0);
    await run.pass(SCENE_MS * 3);
    expect(run.calls.reloads).toBe(1);
    expect(run.timers()).toBe(0);

    const finale = stage();
    finale.runner.run(["finale"]);
    await finale.pass(RELOAD_MS + SCENE_MS * 3);
    expect(finale.calls.reloads).toBe(0);
  }, 30_000);
});
