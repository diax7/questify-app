import {
  HOME_BLOCKS,
  HOME_CARDS_MAX,
  cardKey,
  checkHomeContent,
  type BannerSlide,
  type Contact,
  type CountdownCard,
  type CustomPage,
  type EventLayout,
  type FaqEntry,
  type HomeCard,
  type HomeContent,
  type HomeKey,
  type Language,
  type LocalText,
  type MessageKey,
  type PageBlock,
  type PageBlockKind,
  type QuickLink,
  type TextCard,
} from "@questify/shared";

export const EMPTY_TEXT: LocalText = { ar: "", en: "" };

const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

/** A new card's id: eight lowercase letters or digits, from random bytes (a card is named by it for as long as it lives). */
export function newCardId(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(8))): string {
  return Array.from(bytes, (byte) => ID_CHARS.charAt(byte % ID_CHARS.length)).join("");
}

/** The words in the page's language, else in the other one, else nothing. */
export function pickText(text: LocalText, language: Language): string {
  const other = language === "ar" ? text.en : text.ar;
  return text[language] === "" ? other : text[language];
}

export const emptySlide = (): BannerSlide => ({
  title: EMPTY_TEXT,
  subtitle: EMPTY_TEXT,
  action: { type: "none" },
});

export const emptyLink = (): QuickLink => ({
  label: EMPTY_TEXT,
  icon: "star",
  action: { type: "agenda" },
});

export const emptyFaq = (): FaqEntry => ({ question: EMPTY_TEXT, answer: EMPTY_TEXT });

export const emptyContact = (): Contact => ({ label: EMPTY_TEXT, kind: "phone", value: "" });

export const emptyPage = (): CustomPage => ({
  title: EMPTY_TEXT,
  blocks: [emptyPart("text")],
});

/** A new, empty part of the extra page; it is not valid until the organizer writes in it. */
export function emptyPart(kind: PageBlockKind): PageBlock {
  switch (kind) {
    case "heading":
    case "text":
      return { kind, text: EMPTY_TEXT };
    case "list":
      return { kind, items: EMPTY_TEXT };
    case "image":
      // An image part waits for its picture: the save refuses it until one is chosen.
      return { kind, image: "", alt: EMPTY_TEXT };
    default:
      return { kind, label: EMPTY_TEXT, url: "" };
  }
}

/** A slide, a text card or the featured item with this organizer image, or with none (the key left out, T-610b). */
export function withImage<T extends Readonly<{ image?: string }>>(
  item: T,
  image: string | null,
): T {
  const { image: _old, ...rest } = item;
  return (image === null ? rest : { ...rest, image }) as T;
}

export const newTextCard = (id: string): TextCard => ({
  id,
  kind: "text",
  title: EMPTY_TEXT,
  body: EMPTY_TEXT,
});

/** A new countdown to `at` (a UTC ISO time) that hides when it reaches zero. */
export const newCountdownCard = (id: string, at: string): CountdownCard => ({
  id,
  kind: "countdown",
  label: EMPTY_TEXT,
  at,
  atZero: "hide",
  message: EMPTY_TEXT,
});

const HOUR_MS = 3_600_000;

/** Where a new countdown starts: a day from now, on the hour. */
export const tomorrowOnTheHour = (now: number): string =>
  new Date(Math.ceil((now + 24 * HOUR_MS) / HOUR_MS) * HOUR_MS).toISOString();

export const canAddCard = (layout: EventLayout): boolean =>
  layout.content.cards.length < HOME_CARDS_MAX;

/** The layout with one more card, shown, at the end of Home. */
export function addCard(layout: EventLayout, card: HomeCard): EventLayout {
  return {
    ...layout,
    home: { ...layout.home, order: [...layout.home.order, cardKey(card.id)] },
    content: { ...layout.content, cards: [...layout.content.cards, card] },
  };
}

/** The layout without a card: its words, its place in Home and its switch all go. */
export function removeCard(layout: EventLayout, id: string): EventLayout {
  const key = cardKey(id);
  return {
    ...layout,
    home: {
      order: layout.home.order.filter((item) => item !== key),
      hidden: layout.home.hidden.filter((item) => item !== key),
    },
    content: { ...layout.content, cards: layout.content.cards.filter((card) => card.id !== id) },
  };
}

/** The list with the item at `index` moved one place earlier (-1) or later (1); a move off either end changes nothing. */
export function moveWithin<T>(items: readonly T[], index: number, step: -1 | 1): T[] {
  const target = index + step;
  const moving = items[index];
  const other = items[target];
  if (moving === undefined || other === undefined) {
    return [...items];
  }
  return items.map((item, position) =>
    position === index ? other : position === target ? moving : item,
  );
}

/** The entries' own numbers: the ones they have, and one that is not in use for each that has come at the end. */
export function numbered(known: readonly number[], count: number): readonly number[] {
  const free = Math.max(0, ...known) + 1;
  return Array.from({ length: count }, (_none, at) => known[at] ?? free + at - known.length);
}

/** The blocks and sections that wait for the organizer's words, and whether they have any. */
const WRITTEN: Readonly<Partial<Record<string, (content: HomeContent) => boolean>>> = {
  banner: ({ banner }) => banner.length > 0,
  quickLinks: ({ quickLinks }) => quickLinks.length > 0,
  featured: ({ featured }) => featured !== null,
  page: ({ page }) => page !== null,
  about: ({ about }) => about.ar !== "" || about.en !== "",
  faq: ({ faq }) => faq.length > 0,
  contacts: ({ contacts }) => contacts.length > 0,
};

/** The words a card cannot do without: a title alone is no card, and a countdown says what it counts to. */
const wordsOf = (card: HomeCard) => (card.kind === "text" ? card.body : card.label);

/** Whether the app draws nothing for a block, section or card, shown or not, because its words are not written yet. */
export function isUnwritten(key: string, content: HomeContent): boolean {
  const card = content.cards.find(({ id }) => cardKey(id) === key);
  if (card === undefined) {
    return WRITTEN[key]?.(content) === false;
  }
  const { ar, en } = wordsOf(card);
  return ar.trim() === "" && en.trim() === "";
}

/** The label of a Home row: a block's title, or a card's own words (its kind's name while it has none). */
export function homeLabel(
  key: HomeKey,
  content: HomeContent,
  language: Language,
  t: (key: MessageKey) => string,
): string {
  const block = HOME_BLOCKS.find((entry) => entry.block === key);
  if (block !== undefined) {
    return t(block.title);
  }
  const card = content.cards.find((entry) => cardKey(entry.id) === key);
  if (card === undefined) {
    return key;
  }
  const own = pickText(card.kind === "text" ? card.title : card.label, language);
  return own === "" ? t(card.kind === "text" ? "layout.card.text" : "layout.card.countdown") : own;
}

type Problem = Readonly<{ part: string; field?: string; detail?: string; key: MessageKey }>;

/** Which words say what is wrong, by where in the content the server's check found it; the first rule that fits wins. */
const PROBLEMS: readonly Problem[] = [
  { part: "banner", detail: "url", key: "layout.problem.url" },
  { part: "quickLinks", detail: "url", key: "layout.problem.url" },
  { part: "banner", detail: "questId", key: "layout.problem.quest" },
  { part: "quickLinks", detail: "questId", key: "layout.problem.quest" },
  { part: "featured", key: "layout.problem.featured" },
  { part: "banner", field: "title", key: "layout.problem.slideTitle" },
  { part: "quickLinks", field: "label", key: "layout.problem.linkLabel" },
  { part: "cards", field: "body", key: "layout.problem.cardText" },
  { part: "cards", field: "label", key: "layout.problem.cardText" },
  { part: "cards", field: "at", key: "layout.problem.cardTime" },
  { part: "cards", field: "message", key: "layout.problem.cardMessage" },
  { part: "faq", key: "layout.problem.faq" },
  { part: "contacts", field: "label", key: "layout.problem.contactLabel" },
  { part: "contacts", key: "layout.problem.contactValue" },
];

/** What is wrong with the extra page, by where in it the server's check found it. */
function pageProblem(path: readonly string[]): Readonly<{ key: MessageKey; n: number }> {
  const [, , scope, position, field] = path;
  if (scope === "title") {
    return { key: "layout.problem.pageTitle", n: 1 };
  }
  if (scope === "blocks" && /^\d+$/.test(position ?? "")) {
    const key = field === "image" ? "design.pictureMissing" : "layout.problem.pagePart";
    return { key, n: Number(position) + 1 };
  }
  return { key: "layout.problem.pageEmpty", n: 1 };
}

/**
 * What is wrong at a path of the content check (`content.banner.0.title`), in the organizer's words: the words and the
 * number of the slide, link, card or part it names.
 */
export function problemOf(path: string): Readonly<{ key: MessageKey; n: number }> {
  const [, part, position, field, detail] = path.split(".");
  if (part === "page") {
    return pageProblem(path.split("."));
  }
  const rule = PROBLEMS.find(
    (entry) =>
      entry.part === part &&
      (entry.field === undefined || entry.field === field) &&
      (entry.detail === undefined || entry.detail === detail),
  );
  const n = /^\d+$/.test(position ?? "") ? Number(position) + 1 : 1;
  return { key: rule?.key ?? "layout.problem.other", n };
}

/** The first problem of the content, and where it is put right. */
export type ContentFault = Readonly<{
  /** The block, card or info section whose editor holds it. */
  where: string;
  /** The place of its entry in that editor (a slide, a link, a part of the page), from 0; null for one outside a list. */
  entry: number | null;
  /** The field, by its name in the content. */
  field: string;
  says: Readonly<{ key: MessageKey; n: number }>;
}>;

const placeIn = (position: string | undefined): number | null =>
  /^\d+$/.test(position ?? "") ? Number(position) : null;

export function contentFault(content: HomeContent): ContentFault | null {
  const checked = checkHomeContent(content);
  const issue = checked.ok ? undefined : checked.issues[0];
  if (issue === undefined) {
    return null;
  }
  const [, part = "", ...path] = issue.path.split(".");
  // A text is refused as a whole, or in one of its languages: either way it is the same field.
  const field = path.filter((step) => step !== "ar" && step !== "en").at(-1) ?? part;
  const says = problemOf(issue.path);
  if (part === "cards") {
    const card = content.cards[Number(path[0])];
    return { where: card === undefined ? part : cardKey(card.id), entry: null, field, says };
  }
  // The extra page's parts stand one level deeper than the entries of the other lists.
  return { where: part, entry: placeIn(part === "page" ? path[1] : path[0]), field, says };
}
