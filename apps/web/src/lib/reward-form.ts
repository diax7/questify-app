import { toWesternDigits } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import {
  blankReward,
  needsPrizeDesk,
  parseCodes,
  rewardDraftOf,
  rewardProblems,
  type CodesProblem,
  type RewardDraft,
  type RewardField,
  type RewardView,
} from "#src/lib/rewards.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/**
 * The reward form as it is typed: its numbers are text until they are checked. A digital reward's codes and, for the first
 * thing that is handed over, the prize desk's place are part of it.
 */
export type RewardTyped = Omit<RewardDraft, "price" | "stock"> &
  Readonly<{ price: string; stock: string; codes: string; deskAr: string; deskEn: string }>;

export type RewardFormField = RewardField | "image" | "codes" | "desk";

const typedFrom = (draft: RewardDraft): RewardTyped => ({
  ...draft,
  price: String(draft.price),
  stock: String(draft.stock),
  codes: "",
  deskAr: "",
  deskEn: "",
});

/** The form a reward opens with; a new one starts from an item with a usual price and number. */
export const typedOf = (reward: RewardView | null, timeZone: string): RewardTyped =>
  typedFrom(reward === null ? blankReward() : rewardDraftOf(reward, timeZone));

/** A whole number typed with the digits of any keyboard, with or without its commas; NaN when there is none. */
export function numberTyped(text: string): number {
  const digits = toWesternDigits(text).replaceAll(/[,\s]/g, "");
  return digits === "" ? Number.NaN : Number(digits);
}

/** What is typed as the reward it would make. */
export function draftOf({
  codes: _codes,
  deskAr: _deskAr,
  deskEn: _deskEn,
  ...typed
}: RewardTyped): RewardDraft {
  return {
    ...typed,
    price: numberTyped(typed.price),
    stock: numberTyped(typed.stock),
    perPlayerLimit: toWesternDigits(typed.perPlayerLimit).trim(),
  };
}

/** The codes in the form, or what is wrong with them; none typed is fine, they can be added later. */
export function codesOf({
  kind,
  codes,
}: Pick<RewardTyped, "kind" | "codes">): Readonly<{ codes: string[] } | { problem: CodesProblem }> {
  return kind !== "digital" || codes.trim() === "" ? { codes: [] } : parseCodes(codes);
}

/** What the form is about: what is out of the reward's stock now, whether it is saved already, and the desk's place. */
export type RewardAbout = Readonly<{ unitsOut: number; saved: boolean; deskSet: boolean }>;

/** Whether the form asks for the prize desk's place too: the first item that is handed over there (FR-1716). */
export const asksDesk = ({ kind }: Pick<RewardTyped, "kind">, { saved, deskSet }: RewardAbout) =>
  needsPrizeDesk(kind, saved, deskSet);

/** Every field that cannot be saved as it is typed. */
export function typedProblems(typed: RewardTyped, about: RewardAbout): readonly RewardFormField[] {
  const noPlace = typed.deskAr.trim() === "" && typed.deskEn.trim() === "";
  return [
    ...rewardProblems(draftOf(typed), about.unitsOut),
    ...("problem" in codesOf(typed) ? (["codes"] as const) : []),
    ...(asksDesk(typed, about) && noPlace ? (["desk"] as const) : []),
  ];
}

/** Whether a field stands empty: that it is missing is said when the form is sent, not when somebody passes by. */
export function isBlank(typed: RewardTyped, field: RewardFormField): boolean {
  switch (field) {
    case "name":
      return typed.nameAr.trim() === "" && typed.nameEn.trim() === "";
    case "desk":
      return typed.deskAr.trim() === "" && typed.deskEn.trim() === "";
    case "image":
      return typed.image === null;
    default:
      return typed[field].trim() === "";
  }
}

/** A field the server refused, and since then how many units are out when that was why. */
export type RewardRefused = Readonly<{ field: RewardFormField; unitsOut?: number }>;

const FIELDS: Readonly<Record<string, RewardFormField>> = {
  name: "name",
  price: "price",
  stock: "stock",
  perPlayerLimit: "perPlayerLimit",
  opensAt: "opensAt",
  closesAt: "closesAt",
  codes: "codes",
};

/** The field a refusal is about, so it is said under it; undefined for a refusal about none of them. */
export function refusedReward(body: unknown): RewardRefused | undefined {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  switch (errorCodeOf(body)) {
    case "stock_below_reserved": {
      const unitsOut = details["unitsOut"];
      return { field: "stock", ...(typeof unitsOut === "number" ? { unitsOut } : {}) };
    }
    case "image_unknown":
      return { field: "image" };
    default: {
      const field = FIELDS[String(details["field"])];
      return field === undefined ? undefined : { field };
    }
  }
}

/** The new reward's id in the answer that made it. */
export const madeRewardId = (body: unknown): string | null => {
  const reward = isRecord(body) ? body["reward"] : undefined;
  const id = isRecord(reward) ? reward["id"] : undefined;
  return typeof id === "string" ? id : null;
};

/** What the server did with the codes that were sent. */
export const codesAdded = (body: unknown): Readonly<{ added: number; duplicates: number }> => ({
  added: isRecord(body) ? Number(body["added"] ?? 0) : 0,
  duplicates: isRecord(body) ? Number(body["duplicates"] ?? 0) : 0,
});

/** One line of the stock table: a reward whose number is counted by hand, and the number typed for it. */
export type StockLine = Readonly<{ reward: RewardView; typed: string | undefined }>;

/** Rewards with a number of their own; a digital one has as many as it has codes. */
export const countedRewards = (rewards: readonly RewardView[]): readonly RewardView[] =>
  rewards.filter(({ kind }) => kind !== "digital");

/** The most units of one reward. */
export const STOCK_MOST = 100_000;

/** Whether the number typed for a reward can be its stock: not under what is out already. */
export function stockFits({ reward, typed }: StockLine): boolean {
  const value = typed === undefined ? reward.stock : numberTyped(typed);
  return Number.isInteger(value) && value >= Math.max(0, reward.unitsOut) && value <= STOCK_MOST;
}

/** The new number of a reward, or undefined while it is the one it has. */
export function stockChange({ reward, typed }: StockLine): number | undefined {
  const value = typed === undefined ? reward.stock : numberTyped(typed);
  return value === reward.stock ? undefined : value;
}
