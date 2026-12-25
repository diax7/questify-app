import type { MessageKey, QuestVerification } from "@questify/shared";
import type { DeviceLine } from "#src/lib/devices.ts";
import type { CategoryView, QuestView } from "#src/lib/quests.ts";

/**
 * Where a quest is scanned (FR-301): at the sign of its printed code, or without one at a station, at a kiosk or by an
 * operator. A code on a screen never stands beside a printed one (ADR-240).
 */
export const SCAN_PLACES = ["station", "kiosk", "operator"] as const;
export type ScanPlace = (typeof SCAN_PLACES)[number];

const WAYS: Readonly<Record<ScanPlace, QuestVerification>> = {
  station: "screen_qr",
  kiosk: "kiosk",
  operator: "my_qr",
};

export const PLACE_NAMES: Readonly<Record<ScanPlace, MessageKey>> = {
  station: "device.kind.station",
  kiosk: "device.kind.kiosk",
  operator: "editors.scan.operator",
};

type Scanned = Pick<QuestView, "type" | "verification" | "steps">;

/** How many signs the page of codes has for a quest: a stamp card has one for each of its steps. */
export const signsOf = ({ type, verification, steps = [] }: Scanned): number =>
  type === "passport" ? steps.length : Number(verification.includes("quest_qr"));

/** Where a scan quest without a printed code is scanned instead; none for any other quest. */
export const placesOf = (quest: Scanned): readonly ScanPlace[] =>
  quest.type !== "scan_qr" || signsOf(quest) > 0
    ? []
    : SCAN_PLACES.filter((place) => quest.verification.includes(WAYS[place]));

/** A scan quest that has no code to print, in the shape the page of codes finds things by. */
export type Unprinted = Readonly<{
  /** The quest's. */
  id: string;
  stageId: string;
  stage: CategoryView["name"];
  title: QuestView["title"];
  step: null;
  places: readonly ScanPlace[];
}>;

/** The scan quests without a printed code, in the order of the trail. */
export const unprintedOf = (stages: readonly CategoryView[]): readonly Unprinted[] =>
  stages.flatMap(({ id: stageId, name: stage, quests }) =>
    quests
      .map((quest) => ({
        id: quest.id,
        stageId,
        stage,
        title: quest.title,
        step: null,
        places: placesOf(quest),
      }))
      .filter(({ places }) => places.length > 0),
  );

type Device = Pick<DeviceLine, "id" | "kind" | "label" | "questId" | "status">;

/** The stations, or the kiosks, that are paired for a quest now. */
export const pairedFor = <One extends Device>(
  devices: readonly One[],
  questId: string,
  place: ScanPlace,
): readonly One[] =>
  devices.filter(
    (device) => device.kind === place && device.questId === questId && device.status === "active",
  );

/** Whether nobody can do a quest because it waits for a device: no other way is on, as the launch checklist counts it. */
export const waitsForDevice = (
  { id, places }: Pick<Unprinted, "id" | "places">,
  devices: readonly Device[],
): boolean =>
  !places.includes("operator") &&
  places.every((place) => pairedFor(devices, id, place).length === 0);
