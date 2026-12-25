import { toLocalInput, type MessageKey } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import type { CategoryView } from "#src/lib/quests.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** A stage of the trail (a category) as its form holds it: a time as the wall clock of the event, empty when not set. */
export type StageTyped = Readonly<{
  nameAr: string;
  nameEn: string;
  orderMode: CategoryView["orderMode"];
  opensAt: string;
  /** The stage that has to be finished first; empty for none. */
  unlockAfter: string;
  /** Points for finishing all of it; `NaN` while the box is empty. */
  completionBonus: number;
  /** The gift its bonus comes with; empty for none. */
  itemId: string;
  refresh: CategoryView["refresh"];
  hidden: boolean;
}>;

export const BLANK_STAGE: StageTyped = {
  nameAr: "",
  nameEn: "",
  orderMode: "any",
  opensAt: "",
  unlockAfter: "",
  completionBonus: 0,
  itemId: "",
  refresh: "none",
  hidden: false,
};

export const stageTypedOf = (stage: CategoryView, timeZone: string): StageTyped => ({
  nameAr: stage.name.ar ?? "",
  nameEn: stage.name.en ?? "",
  orderMode: stage.orderMode,
  opensAt: stage.opensAt === null ? "" : toLocalInput(new Date(stage.opensAt), timeZone),
  unlockAfter: stage.unlockAfter ?? "",
  completionBonus: stage.completionBonus,
  itemId: stage.itemId ?? "",
  refresh: stage.refresh,
  hidden: stage.hidden,
});

const orNull = (text: string): string | null => (text === "" ? null : text);

/** What the API takes of a stage: everything it has. An empty bonus is none. */
export const stageBody = (typed: StageTyped): Record<string, unknown> => ({
  name: { ar: typed.nameAr, en: typed.nameEn },
  orderMode: typed.orderMode,
  opensAt: orNull(typed.opensAt),
  unlockAfter: orNull(typed.unlockAfter),
  completionBonus: Number.isNaN(typed.completionBonus) ? 0 : typed.completionBonus,
  itemId: orNull(typed.itemId),
  refresh: typed.refresh,
  hidden: typed.hidden,
});

/** Only what somebody changed about it. */
export function stageChanges(typed: StageTyped, before: StageTyped): Record<string, unknown> {
  const then = stageBody(before);
  return Object.fromEntries(
    Object.entries(stageBody(typed)).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(then[key]),
    ),
  );
}

/** Whether a stage has any rule beside its name. */
export const hasRules = (typed: StageTyped): boolean =>
  Object.keys(stageChanges({ ...typed, nameAr: "", nameEn: "" }, BLANK_STAGE)).length > 0;

export type StageField = "name" | "opensAt" | "unlockAfter" | "completionBonus" | "refresh";

const BONUS_MOST = 100_000;

/** The words under a field of the form. */
export const STAGE_WRONG: Readonly<Record<StageField, MessageKey>> = {
  name: "quests.invalid.name",
  opensAt: "quests.invalid.opensAt",
  unlockAfter: "editors.wrong.unlockAfter",
  completionBonus: "quests.invalid.points",
  refresh: "quests.invalid.refresh",
};

/** What the API would refuse about it, before anything is sent. */
export function stageProblems(typed: StageTyped): readonly StageField[] {
  const { nameAr, nameEn, completionBonus } = typed;
  const pays =
    Number.isNaN(completionBonus) ||
    (Number.isInteger(completionBonus) && completionBonus >= 0 && completionBonus <= BONUS_MOST);
  return [
    ...(nameAr.trim() === "" && nameEn.trim() === "" ? (["name"] as const) : []),
    ...(pays ? [] : (["completionBonus"] as const)),
  ];
}

/** The field the API's refusal is about; undefined when it is about none of them. */
export function refusedStage(body: unknown): StageField | undefined {
  const details = isRecord(body) ? body["details"] : undefined;
  const field = isRecord(details) ? String(details["field"]) : "";
  return errorCodeOf(body) === "invalid_category" && Object.hasOwn(STAGE_WRONG, field)
    ? (field as StageField)
    : undefined;
}
