import type { MessageKey } from "@questify/shared";
import type { WebArtName } from "#src/lib/art-names.ts";
import { SCENES, scenesOf, type Scene } from "#src/lib/big-screen.ts";
import { devicesOf, type DeviceLine } from "#src/lib/devices.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import type { IconName } from "#src/ui/Icon.tsx";

/** The organizer's list of scenes: which ones the big screen shows, and in which order (FR-631, FR-1612, ADR-855). */

const SCENE_NAMES = {
  ranking: "bigScreen.scene.ranking",
  join: "venue.scene.join",
  community: "bigScreen.scene.community",
  poll: "bigScreen.scene.poll",
  photo: "bigScreen.scene.photo",
  sponsors: "venue.scene.sponsors",
} as const satisfies Record<Scene, MessageKey>;

/** What the team calls a scene. */
export const sceneNameKey = (scene: Scene): MessageKey => SCENE_NAMES[scene];

/** The picture of a scene is the picture of what it shows; sponsors have none, so they keep the menu's sign. */
export const SCENE_LEAD: Readonly<
  Record<Scene, Readonly<{ art: WebArtName }> | Readonly<{ icon: IconName }>>
> = {
  ranking: { art: "podium" },
  join: { art: "invitation" },
  community: { art: "flag-up" },
  poll: { art: "quest-vote" },
  photo: { art: "photo" },
  sponsors: { icon: "sponsor" },
};

/** One line of the list: a scene and whether the big screen shows it. */
export type SceneRow = Readonly<{ scene: Scene; on: boolean }>;

/** The page's reading (`GET …/big-screen`). */
export type BigScreenPlan = Readonly<{
  scenes: readonly Scene[];
  offered: readonly Scene[];
  enabled: boolean;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** The plan in an answer, or undefined when it is not one. */
export function planOf(body: unknown): BigScreenPlan | undefined {
  if (!isRecord(body) || !Array.isArray(body["scenes"]) || !Array.isArray(body["offered"])) {
    return undefined;
  }
  return {
    scenes: scenesOf(body["scenes"]),
    offered: scenesOf(body["offered"]),
    enabled: body["enabled"] === true,
  };
}

/** The offered scenes as lines: the ones that show first, in their order, then the others. */
export function rowsFor(plan: BigScreenPlan): readonly SceneRow[] {
  const picked = plan.scenes.filter((scene) => plan.offered.includes(scene));
  const rest = plan.offered.filter((scene) => !picked.includes(scene));
  return [
    ...picked.map((scene) => ({ scene, on: true })),
    ...rest.map((scene) => ({ scene, on: false })),
  ];
}

const isOn = (row: SceneRow): boolean => row.on;

/**
 * The lines with a scene moved past the next one that shows. A line that is off is passed by, because it has no place on
 * the screen. Null when there is nothing to move past, or the scene does not show.
 */
export function moveRow(
  rows: readonly SceneRow[],
  scene: Scene,
  by: -1 | 1,
): readonly SceneRow[] | null {
  const shown = rows.filter(isOn);
  const at = shown.findIndex((row) => row.scene === scene);
  const moved = shown[at];
  const passed = shown[at + by];
  if (moved === undefined || passed === undefined) {
    return null;
  }
  const others = rows.filter((row) => row !== moved);
  const to = others.indexOf(passed) + (by === 1 ? 1 : 0);
  return [...others.slice(0, to), moved, ...others.slice(to)];
}

/** Where a scene stands among the ones that show, counted from one. */
export function placeOf(
  rows: readonly SceneRow[],
  scene: Scene,
): Readonly<{ place: number; total: number }> {
  const shown = rows.filter(isOn);
  return { place: shown.findIndex((row) => row.scene === scene) + 1, total: shown.length };
}

/** The lines with a scene switched on or off. It keeps its line, so switching it back also gives its place back. */
export const toggleRow = (rows: readonly SceneRow[], scene: Scene): readonly SceneRow[] =>
  rows.map((row) => (row.scene === scene ? { scene, on: !row.on } : row));

/** The scenes to save: the ones that show, in order. */
export const scenesToSave = (rows: readonly SceneRow[]): readonly Scene[] =>
  rows.filter(isOn).map((row) => row.scene);

/** Why a scene cannot show now, and the event's page where that changes. */
export type MissingScene = Readonly<{
  scene: Scene;
  why: MessageKey;
  page: string;
  act: MessageKey;
}>;

const MISSING = {
  ranking: { why: "ranking.off", page: "features", act: "studio.menu.features" },
  join: { why: "venue.scene.joinOff", page: "details", act: "studio.menu.details" },
  sponsors: {
    why: "studio.empty.sponsors",
    page: "sponsors",
    act: "studio.empty.sponsors.action",
  },
} as const satisfies Partial<Record<Scene, Omit<MissingScene, "scene">>>;

const canMiss = (scene: Scene): scene is keyof typeof MISSING => scene in MISSING;

/**
 * The scenes this event cannot show now, each with its reason. Nobody joins an event that is over, so there is nothing to
 * mend about joining then; a photo wall is only missing where Questify keeps no photos, which no page changes.
 */
export function missingOf(plan: BigScreenPlan, over: boolean): readonly MissingScene[] {
  return SCENES.filter(canMiss)
    .filter((scene) => !plan.offered.includes(scene) && !(over && scene === "join"))
    .map((scene) => ({ scene, ...MISSING[scene] }));
}

const REFUSED: Readonly<Record<string, MessageKey>> = {
  ranking_off: MISSING.ranking.why,
  join_off: MISSING.join.why,
  no_sponsors: MISSING.sponsors.why,
};

/** Why the server did not keep the list, when a scene in it can no longer show; undefined for any other answer. */
export function refusedKeyOf(body: unknown): MessageKey | undefined {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  return errorCodeOf(body) === "invalid_big_screen" ? REFUSED[String(details["field"])] : undefined;
}

/** The event's paired big screens in the list of its devices (`GET …/devices`), or undefined when it is not that list. */
export const pairedScreensOf = (body: unknown): readonly DeviceLine[] | undefined =>
  devicesOf(body)?.filter(({ kind, status }) => kind === "screen" && status !== "revoked");
