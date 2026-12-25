import { isRecord } from "#src/lib/is-record.ts";
import { nextRank, type Prize } from "#src/lib/prizes.ts";
import type { QuestItem } from "#src/lib/quest-items.ts";
import { numberTyped } from "#src/lib/reward-form.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** The two texts players read about a thing that is handed over, in both languages. */
export type ThingTexts = Readonly<{
  nameAr: string;
  nameEn: string;
  aboutAr: string;
  aboutEn: string;
}>;

/** Where the prize desk stands, when a form asks for it with the first thing that is handed over there. */
export type DeskTyped = Readonly<{ deskAr: string; deskEn: string }>;

const NO_TEXTS: ThingTexts & DeskTyped = {
  nameAr: "",
  nameEn: "",
  aboutAr: "",
  aboutEn: "",
  deskAr: "",
  deskEn: "",
};

const textsOf = ({
  name,
  description,
}: Pick<Prize, "name" | "description">): ThingTexts & DeskTyped => ({
  ...NO_TEXTS,
  nameAr: name.ar ?? "",
  nameEn: name.en ?? "",
  aboutAr: description.ar ?? "",
  aboutEn: description.en ?? "",
});

const textsBody = ({ nameAr, nameEn, aboutAr, aboutEn }: ThingTexts) => ({
  name: { ar: nameAr, en: nameEn },
  description: { ar: aboutAr, en: aboutEn },
});

const none = (...texts: readonly string[]): boolean => texts.join("").trim() === "";

/** The texts that are missing: the thing's name in both languages, and the desk's place when the form asks for it. */
const missing = (
  typed: ThingTexts & DeskTyped,
  asksDesk: boolean,
): readonly ("name" | "desk")[] => {
  const found: readonly ("name" | "desk" | null)[] = [
    none(typed.nameAr, typed.nameEn) ? "name" : null,
    asksDesk && none(typed.deskAr, typed.deskEn) ? "desk" : null,
  ];
  return found.filter((field) => field !== null);
};

/** Whether a field stands empty: that it is missing is said when the form is sent, not when somebody passes by. */
export const isEmptyThing = (typed: ThingTexts & DeskTyped, field: string): boolean =>
  (field === "name" || field === "desk") && missing(typed, true).includes(field);

// ================================================================ a prize for a place of the ranking (FR-519)

/** The last place that can have a prize. */
export const LAST_RANK = 100;

/** A rank prize as it is typed: its places are text until they are checked. */
export type PrizeTyped = ThingTexts &
  DeskTyped &
  Readonly<{ kind: Prize["kind"]; from: string; to: string }>;
export type PrizeField = "ranks" | "name" | "desk";

/** The form a prize opens with; a new one is for the first place that has none yet. */
export function prizeTyped(prize: Prize | null, prizes: readonly Prize[]): PrizeTyped {
  if (prize === null) {
    const next = String(nextRank(prizes));
    return { ...NO_TEXTS, kind: "item", from: next, to: next };
  }
  const { kind, rankFrom, rankTo } = prize;
  return { ...textsOf(prize), kind, from: String(rankFrom), to: String(rankTo) };
}

const isRank = (rank: number): boolean => Number.isInteger(rank) && rank >= 1 && rank <= LAST_RANK;

/** What is wrong with the places that are typed: no such place, or one that another prize has already. */
export function ranksProblem(
  { from, to }: Pick<PrizeTyped, "from" | "to">,
  others: readonly Pick<Prize, "rankFrom" | "rankTo">[],
): "wrong" | "taken" | null {
  const [first, last] = [numberTyped(from), numberTyped(to)];
  if (!isRank(first) || !isRank(last) || first > last) {
    return "wrong";
  }
  return others.some(({ rankFrom, rankTo }) => first <= rankTo && last >= rankFrom)
    ? "taken"
    : null;
}

/** Whether the form asks where the prize desk stands: a new item is handed over there, and it has no place yet. */
export const asksPrizeDesk = (
  { kind }: Pick<PrizeTyped, "kind">,
  saved: boolean,
  deskSet: boolean,
): boolean => !saved && kind === "item" && !deskSet;

/** Every field that cannot be saved as it is typed. Once the event has started the places are not asked for any more. */
export function prizeProblems(
  typed: PrizeTyped,
  about: Readonly<{ others: readonly Prize[]; locked: boolean; asksDesk: boolean }>,
): readonly PrizeField[] {
  const { others, locked, asksDesk } = about;
  const ranks = !locked && ranksProblem(typed, others) !== null;
  return [...(ranks ? (["ranks"] as const) : []), ...missing(typed, asksDesk)];
}

/** What saves the prize: a new one with its kind, a saved one without, and only its texts once the event has started. */
export function prizeBody(typed: PrizeTyped, about: Readonly<{ saved: boolean; locked: boolean }>) {
  const ranks = { rankFrom: numberTyped(typed.from), rankTo: numberTyped(typed.to) };
  return {
    ...(about.saved ? {} : { kind: typed.kind }),
    ...(about.saved && about.locked ? {} : ranks),
    ...textsBody(typed),
  };
}

/** Which field of the prize the server refused, or null when it was about something else. */
export function refusedPrize(body: unknown): PrizeField | null {
  switch (errorCodeOf(body)) {
    case "overlap":
      return "ranks";
    case "desk_needed":
      return "desk";
    default: {
      const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
      return details["field"] === "name" ? "name" : details["field"] === "rankTo" ? "ranks" : null;
    }
  }
}

// ================================================================ a thing a quest gives (FR-522)

/** The most of one thing the server takes. */
export const ITEM_STOCK_MOST = 100_000;

export type ItemTyped = ThingTexts & DeskTyped & Readonly<{ stock: string }>;
export type ItemField = "name" | "stock" | "desk";

export const itemTyped = (item: QuestItem | null): ItemTyped =>
  item === null
    ? { ...NO_TEXTS, stock: "10" }
    : { ...textsOf(item), stock: String(item.stockTotal) };

/** Every field that cannot be saved; no fewer than are out already, reserved or handed over. */
export function itemProblems(
  typed: ItemTyped,
  { unitsOut, asksDesk }: Readonly<{ unitsOut: number; asksDesk: boolean }>,
): readonly ItemField[] {
  const stock = numberTyped(typed.stock);
  const counts = Number.isInteger(stock) && stock >= unitsOut && stock <= ITEM_STOCK_MOST;
  return [...missing(typed, asksDesk), ...(counts ? [] : (["stock"] as const))];
}

export const itemBody = (typed: ItemTyped) => ({
  ...textsBody(typed),
  stockTotal: numberTyped(typed.stock),
});

/** How many are out by now, when the server refused a smaller number than that; null for another refusal. */
export function refusedStock(body: unknown): number | null {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  const out = details["unitsOut"];
  return errorCodeOf(body) === "stock_below_reserved" && typeof out === "number" ? out : null;
}
