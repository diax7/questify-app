import {
  souvenirListSchema,
  type SouvenirBody,
  type SouvenirList,
  type SouvenirRule,
} from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import { ranksProblem } from "#src/lib/prize-form.ts";
import { numberTyped } from "#src/lib/reward-form.ts";

/** Where an event's souvenirs are read and changed. */
export const SOUVENIRS = "/souvenirs";

/** The most letters of a souvenir's name: it stands under a player's own in every event they go to. */
export const SOUVENIR_NAME_MOST = 60;

/** The frames an event can give away. */
export const SOUVENIR_FRAMES: readonly string[] = Array.from(
  { length: 14 },
  (_, at) => `frame-${String(at + 1).padStart(2, "0")}`,
);

/** The one character an event can give away. */
const CHARACTER = "chest";

/** A souvenir as it is typed. The frame, the stage and the places are kept while something else is chosen. */
export type SouvenirTyped = Readonly<{
  kind: SouvenirBody["kind"];
  nameAr: string;
  nameEn: string;
  frame: string;
  audience: SouvenirBody["audience"];
  /** The stage somebody has to finish; the page fills in the first one when none is chosen yet. */
  stage: string;
  from: string;
  to: string;
}>;
export type SouvenirField = "name" | "ranks";

/** A new souvenir is a frame for everyone who joined; its places are the podium's. */
const FRESH: SouvenirTyped = {
  kind: "frame",
  nameAr: "",
  nameEn: "",
  frame: "frame-01",
  audience: "joined",
  stage: "",
  from: "1",
  to: "3",
};

const rankOr = (rank: number | null, fresh: string): string =>
  rank === null ? fresh : String(rank);

/** The form a souvenir opens with: a draft as it is saved, else a new one. */
export function souvenirTyped(rule: SouvenirRule | null): SouvenirTyped {
  if (rule === null) {
    return FRESH;
  }
  const { item, audience, categoryId, rankFrom, rankTo } = rule;
  return {
    kind: item.kind,
    nameAr: item.name.ar,
    nameEn: item.name.en,
    frame: (item.kind === "frame" ? item.visualKey : null) ?? FRESH.frame,
    audience,
    stage: categoryId ?? FRESH.stage,
    from: rankOr(rankFrom, FRESH.from),
    to: rankOr(rankTo, FRESH.to),
  };
}

/** Whether the name stands empty in one of the languages: that is said when the form is sent. */
export const nameMissing = ({ nameAr, nameEn }: SouvenirTyped): boolean =>
  nameAr.trim() === "" || nameEn.trim() === "";

/** Every field that cannot be saved as it is typed. */
export function souvenirProblems(typed: SouvenirTyped): readonly SouvenirField[] {
  const wrong: readonly (SouvenirField | null)[] = [
    nameMissing(typed) ? "name" : null,
    typed.audience === "rank" && ranksProblem(typed, []) !== null ? "ranks" : null,
  ];
  return wrong.filter((field) => field !== null);
}

/** The picture the souvenir has: a title has none, it stands on the plate under a player's name. */
export const souvenirVisual = ({ kind, frame }: SouvenirTyped): string | null =>
  ({ frame, character: CHARACTER, title: null })[kind];

/** What saves the souvenir: only what belongs to its kind and to who gets it. */
export function souvenirBody(typed: SouvenirTyped): SouvenirBody {
  const { kind, nameAr, nameEn, audience, stage, from, to } = typed;
  const ranked = audience === "rank";
  return {
    kind,
    name: { ar: nameAr.trim(), en: nameEn.trim() },
    visualKey: souvenirVisual(typed),
    audience,
    categoryId: audience === "category" ? stage : null,
    rankFrom: ranked ? numberTyped(from) : null,
    rankTo: ranked ? numberTyped(to) : null,
  };
}

export const readSouvenirs = (body: unknown): SouvenirList | undefined =>
  souvenirListSchema.safeParse(body).data;

/** How many souvenirs one "Send" gave out. */
export function sentBy(body: unknown): number {
  const granted = isRecord(body) ? body["granted"] : undefined;
  return typeof granted === "number" ? granted : 0;
}

/**
 * How many still wait to be sent, for the page's one button. The server sends by itself every few seconds, so what is on
 * its way right now is not counted: only what the last two looks both found, or what has failed.
 */
export function stillWaiting({ due, failed }: SouvenirList, dueBefore: number): number {
  return failed > 0 ? due : Math.min(due, dueBefore);
}
