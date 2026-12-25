import {
  GAME_LEVEL_KEYS,
  joinList,
  type ChangeSetItem,
  type Language,
  type MessageKey,
  type QuestVerification,
} from "@questify/shared";
import { valueText } from "#src/lib/change-sets.ts";
import { dateTime } from "#src/lib/clock.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { Translate } from "#src/lib/language.ts";
import { KIND_NAMES } from "#src/lib/quest-families.ts";

type Target = ChangeSetItem["target"];
type Words = Readonly<Record<string, MessageKey>>;

/** How a scan is verified (FR-301), in words. */
export const VERIFY_NAMES: Readonly<Record<QuestVerification, MessageKey>> = {
  quest_qr: "quests.verification.questQr",
  my_qr: "quests.verification.myQr",
  nfc: "quests.verification.nfc",
  screen_qr: "quests.verification.screenQr",
  kiosk: "quests.verification.kiosk",
};

/** The values that are short codes, in words: one of them, a list, or the ones of a set that are on. */
const CODES: Readonly<Record<Target, Readonly<Record<string, Words>>>> = {
  quest: { type: KIND_NAMES, difficulty: GAME_LEVEL_KEYS, verification: VERIFY_NAMES },
  category: {
    orderMode: { any: "quests.field.orderAny", in_order: "quests.category.inOrder" },
    refresh: {
      none: "quests.field.refreshNone",
      daily: "quests.field.refreshDaily",
      weekly: "quests.field.refreshWeekly",
    },
  },
  reward: {
    kind: {
      item: "office.kind.item",
      experience: "office.kind.experience",
      digital: "office.kind.digital",
    },
    section: {
      featured: "rewards.section.featured",
      merch: "rewards.section.merch",
      food: "rewards.section.food",
      experiences: "rewards.section.experiences",
    },
    tags: { new: "rewards.tag.new", limited: "rewards.tag.limited" },
  },
};

/** What a kind of quest holds of its own, a stamp card's steps, a picture, a code: too long or not to be told. */
const UNTOLD: ReadonlySet<string> = new Set(["config", "steps", "image", "entryCode"]);

/** What the words of a value need beside it. */
export type Telling = Readonly<{
  t: Translate;
  language: Language;
  /** The event's own time. */
  zone: string;
  /** The names of the event's stages and quest items, by their ids. */
  names: ReadonlyMap<string, string>;
}>;

const codesIn = (value: unknown): readonly unknown[] =>
  Array.isArray(value)
    ? value
    : isRecord(value)
      ? Object.keys(value).filter((key) => value[key] === true)
      : [value];

/** The codes in words, "Easy", "New, Limited"; null when one of them has none. */
function codeText(words: Words, value: unknown, { t, language }: Telling): string | null {
  const codes = codesIn(value);
  const named = codes.flatMap((code) => {
    const key = typeof code === "string" && Object.hasOwn(words, code) ? words[code] : undefined;
    return key === undefined ? [] : [t(key)];
  });
  if (named.length < codes.length) {
    return null;
  }
  return named.length === 0 ? valueText(null, t) : joinList(named, language);
}

/** The name of a stage or of a quest item; null for one that is not there any more. */
function nameText(id: unknown, { names }: Telling): string | null {
  return names.get(String(id)) ?? null;
}

function timeText(at: unknown, { zone, language }: Telling): string {
  return dateTime(new Date(String(at)), zone, language);
}

/** A pin on the map: "24.7136, 46.6753 · Radius in meters: 100". */
function pinText(value: unknown, { t }: Telling): string | null {
  if (!isRecord(value)) {
    return null;
  }
  const { lat, lng, radiusM } = value;
  return `${String(lat)}, ${String(lng)} · ${t("editors.quest.radius")}: ${String(radiusM)}`;
}

const plainText = (value: unknown, { t }: Telling): string => valueText(value, t);

/** The values that are told in a way of their own, by the name of their field. */
const TOLD: Readonly<Record<string, (value: unknown, telling: Telling) => string | null>> = {
  opensAt: timeText,
  closesAt: timeText,
  categoryId: nameText,
  unlockAfter: nameText,
  itemId: nameText,
  place: pinText,
};

/**
 * What a field of a planned change holds, in words: a time in the event's own time, a stage by its name, a kind by its
 * name. Null for what cannot be told in a line: the page then says only that it changes.
 */
export function changeText(
  target: Target,
  field: string,
  value: unknown,
  telling: Telling,
): string | null {
  if (UNTOLD.has(field)) {
    return null;
  }
  if (value === null || value === undefined) {
    return valueText(value, telling.t);
  }
  const words = CODES[target][field];
  return words === undefined
    ? (TOLD[field] ?? plainText)(value, telling)
    : codeText(words, value, telling);
}
