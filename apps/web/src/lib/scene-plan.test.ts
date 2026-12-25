import { describe, expect, it } from "vitest";
import { SCENES } from "#src/lib/big-screen.ts";
import {
  SCENE_LEAD,
  missingOf,
  moveRow,
  pairedScreensOf,
  placeOf,
  planOf,
  refusedKeyOf,
  rowsFor,
  sceneNameKey,
  scenesToSave,
  toggleRow,
  type BigScreenPlan,
  type SceneRow,
} from "#src/lib/scene-plan.ts";

const planFrom = (body: object): BigScreenPlan => {
  const plan = planOf(body);
  if (plan === undefined) {
    throw new Error("not a plan");
  }
  return plan;
};

const plan = planFrom({
  scenes: ["poll", "ranking"],
  offered: ["ranking", "community", "poll"],
  enabled: true,
});

const refusal = (field: string) => ({ code: "invalid_big_screen", details: { field } });

/** The lines as one text, a scene that is off in brackets. */
const written = (rows: readonly SceneRow[] | null): string | undefined =>
  rows?.map((row) => (row.on ? row.scene : `(${row.scene})`)).join(" ");

describe("the organizer's list of scenes", () => {
  it("reads the plan, and refuses an answer that is not one", () => {
    expect(plan).toEqual({
      scenes: ["poll", "ranking"],
      offered: ["ranking", "community", "poll"],
      enabled: true,
    });
    expect(planOf({ scenes: ["poll"] })).toBeUndefined();
    expect(planOf(null)).toBeUndefined();
    expect(planOf({ scenes: [], offered: [], enabled: "yes" })).toMatchObject({ enabled: false });
  });

  it("lists the scenes that show first in their order, then the others", () => {
    expect(written(rowsFor(plan))).toBe("poll ranking (community)");
  });

  it("leaves out a scene that shows no more because it is no longer offered", () => {
    const off = { ...plan, scenes: ["ranking", "poll"], offered: ["community", "poll"] } as const;
    expect(written(rowsFor(off))).toBe("poll (community)");
  });

  it("has a name and a picture for every scene, no two the same", () => {
    const names = SCENES.map(sceneNameKey);
    const leads = SCENES.map((scene) => JSON.stringify(SCENE_LEAD[scene]));
    expect(new Set(names).size).toBe(SCENES.length);
    expect(new Set(leads).size).toBe(SCENES.length);
  });
});

describe("changing it", () => {
  const rows: readonly SceneRow[] = [
    { scene: "ranking", on: true },
    { scene: "join", on: false },
    { scene: "poll", on: true },
    { scene: "photo", on: false },
    { scene: "sponsors", on: true },
  ];

  it("moves a scene past the next one that shows, over the lines that are off", () => {
    expect(written(moveRow(rows, "ranking", 1))).toBe("(join) poll ranking (photo) sponsors");
    expect(written(moveRow(rows, "poll", -1))).toBe("poll ranking (join) (photo) sponsors");
    expect(written(moveRow(rows, "sponsors", -1))).toBe("ranking (join) sponsors poll (photo)");
  });

  it("changes what is saved with every move", () => {
    const moved = moveRow(rows, "sponsors", -1) ?? [];
    expect(scenesToSave(moved)).toEqual(["ranking", "sponsors", "poll"]);
    expect(placeOf(moved, "sponsors")).toEqual({ place: 2, total: 3 });
  });

  it("has nowhere to move the first one up, the last one down, or one that is off", () => {
    expect(moveRow(rows, "ranking", -1)).toBeNull();
    expect(moveRow(rows, "sponsors", 1)).toBeNull();
    expect(moveRow(rows, "photo", -1)).toBeNull();
    expect(moveRow(rows, "photo", 1)).toBeNull();
  });

  it("switches a scene off and on again in its own place", () => {
    const off = toggleRow(rows, "poll");
    expect(scenesToSave(off)).toEqual(["ranking", "sponsors"]);
    expect(toggleRow(off, "poll")).toEqual(rows);
  });

  it("may show nothing at all", () => {
    const none = rows.filter((row) => row.on).reduce((all, row) => toggleRow(all, row.scene), rows);
    expect(scenesToSave(none)).toEqual([]);
  });
});

describe("a scene that cannot show now", () => {
  it("says why, and where that changes", () => {
    const missing = missingOf({ ...plan, offered: ["community", "poll"] }, false);
    expect(missing.map(({ scene, why, page }) => [scene, why, page])).toEqual([
      ["ranking", "ranking.off", "features"],
      ["join", "venue.scene.joinOff", "details"],
      ["sponsors", "studio.empty.sponsors", "sponsors"],
    ]);
  });

  it("does not ask to mend joining once the event is over", () => {
    const missing = missingOf({ ...plan, offered: ["ranking", "poll", "sponsors"] }, true);
    expect(missing).toEqual([]);
  });

  it("is silent about photos, which only Questify can keep", () => {
    expect(missingOf({ ...plan, offered: ["ranking", "join", "sponsors"] }, false)).toEqual([]);
  });

  it("names the scene the server refused, and nothing for another refusal", () => {
    expect(refusedKeyOf(refusal("ranking_off"))).toBe("ranking.off");
    expect(refusedKeyOf(refusal("join_off"))).toBe("venue.scene.joinOff");
    expect(refusedKeyOf(refusal("no_sponsors"))).toBe("studio.empty.sponsors");
    expect(refusedKeyOf(refusal("scenes"))).toBeUndefined();
    expect(
      refusedKeyOf({ code: "big_screen_off", details: { field: "ranking_off" } }),
    ).toBeUndefined();
    expect(refusedKeyOf(undefined)).toBeUndefined();
  });
});

/** A device as the server lists it. */
const device = (id: string, kind: string, status: string) => ({
  id,
  kind,
  status,
  label: `Device ${id}`,
  pairedAt: "2026-12-24T16:00:00Z",
  lastSeenAt: "2026-12-24T18:20:00Z",
});

describe("the screens that show the scenes", () => {
  it("are the big screens that are still paired, in the order of the list", () => {
    const devices = [
      device("1", "screen", "active"),
      device("2", "station", "active"),
      device("3", "screen", "revoked"),
      device("4", "screen", "ended"),
      device("5", "kiosk", "active"),
    ];
    expect(pairedScreensOf({ devices })?.map(({ id }) => id)).toEqual(["1", "4"]);
    expect(pairedScreensOf({ devices: [] })).toEqual([]);
  });

  it("are unknown when the answer is not that list", () => {
    expect(pairedScreensOf({ devices: [{ kind: "screen" }] })).toBeUndefined();
    expect(pairedScreensOf(null)).toBeUndefined();
  });
});
