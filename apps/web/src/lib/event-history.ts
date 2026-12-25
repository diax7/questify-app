import {
  eventHistorySchema,
  type EventHistoryEntry,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { valueText } from "#src/lib/change-sets.ts";
import { nameIn, underLine } from "#src/lib/console.ts";
import { historyKeyOf } from "#src/lib/console-history.ts";
import { isolate, type Translate } from "#src/lib/language.ts";
import type { Page } from "#src/lib/use-pages.ts";
import type { IconName } from "#src/ui/Icon.tsx";

type Changed = EventHistoryEntry["changes"][number];

/** One answer of the event's history; undefined when it is not the expected shape. */
export function readHistory(body: unknown): Page<EventHistoryEntry, null> | undefined {
  const parsed = eventHistorySchema.safeParse(body);
  return parsed.success
    ? { rows: parsed.data.entries, next: parsed.data.nextCursor, extra: null }
    : undefined;
}

const FIELD_KEYS = {
  points: "quests.field.points",
  repeatCap: "quests.field.repeatCap",
  visible: "quests.field.visible",
  completionBonus: "quests.field.completionBonus",
  hidden: "quests.field.hidden",
  price: "rewards.price",
  stock: "rewards.stock",
  stockTotal: "rewards.stock",
  perPlayerLimit: "rewards.perPlayerLimit",
  titleAr: "quests.field.titleAr",
  titleEn: "quests.field.titleEn",
  nameAr: "eventChanges.nameAr",
  nameEn: "eventChanges.nameEn",
} as const satisfies Record<Changed["field"], MessageKey>;

const ITEM_ACTIONS = new Map<string, MessageKey>([
  ["quest_item.create", "eventChanges.itemAdded"],
  ["quest_item.update", "eventChanges.itemEdited"],
  ["quest_item.remove", "eventChanges.itemRemoved"],
]);

/** What happened, in the past. */
export const historyWords = (action: string): MessageKey =>
  ITEM_ACTIONS.get(action) ?? historyKeyOf(action) ?? "console.history.eventEdit";

/** By how an action begins, the exact ones first: the picture its page has in the menu, so like things look alike. */
const ICONS: readonly (readonly [start: string, icon: IconName])[] = [
  ["event.branding", "palette"],
  ["event.layout", "palette"],
  ["event.texts", "palette"],
  ["event.terms", "palette"],
  ["event.features", "toggles"],
  ["event.join", "userPlus"],
  ["event.names", "userPlus"],
  ["event.shop", "gift"],
  ["event.rank_prizes", "trophy"],
  ["event.results", "trophy"],
  ["event.", "edit"],
  ["quest", "compass"],
  ["category.", "compass"],
  ["community.", "compass"],
  ["reward.", "gift"],
  ["souvenir.", "gift"],
  ["rank_prize.", "trophy"],
  ["session.", "calendar"],
  ["map.", "map"],
  ["sponsor.", "sponsor"],
  ["announcement.", "megaphone"],
  ["big_screen.", "screen"],
  ["photo_wall.", "screen"],
  ["boost.", "bolt"],
];

export const historyIcon = (action: string): IconName =>
  ICONS.find(([start]) => action.startsWith(start))?.[1] ?? "clock";

/** "Points from 40 to 90": one thing that is different now. */
export const changeLine = ({ field, before, after }: Changed, t: Translate): string =>
  [
    t(FIELD_KEYS[field]),
    t("eventChanges.before", { value: isolate(valueText(before, t)) }),
    t("eventChanges.after", { value: isolate(valueText(after, t)) }),
  ].join(" ");

/** What it was about, and what is different on it now; undefined when what happened says it all. */
export const historyDetail = (
  { name, reference, changes }: EventHistoryEntry,
  language: Language,
  t: Translate,
): string | undefined =>
  underLine(language, [
    nameIn(name, language) || reference,
    ...changes.map((change) => changeLine(change, t)),
  ]);

/** Who did it: their email, or that it was Questify. */
export const historyWho = ({ actor, email }: EventHistoryEntry, t: Translate): string =>
  actor === "support" ? t("support.questify") : (email ?? t("eventChanges.team"));
