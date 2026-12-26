import type { Language, OneLanguagePlace, OneLanguageThing } from "@questify/shared";
import { EVENT_PAGES } from "#src/lib/dashboard-nav.ts";
import { otherLanguage, type Translate } from "#src/lib/language.ts";
import { isLink } from "#src/lib/menu-rows.ts";
import type { IconName } from "#src/ui/Icon.tsx";

type Page = (typeof EVENT_PAGES)[number];

/** The place in the address of the list of texts that stand in one language only: `?edit=languages`. */
export const LANGUAGES = "languages";

/** The page a text is written on, what opens it there, and its own title when that is not the page's. */
type Written = Readonly<{
  page: string;
  open?: "edit" | "stage" | "pin";
  /** The drawer of something the event has once. */
  drawer?: string;
  title?: Page["label"];
}>;

const WRITTEN: Readonly<Record<OneLanguagePlace, Written>> = {
  details: { page: "details" },
  quest: { page: "quests", open: "edit" },
  stage: { page: "quests", open: "stage" },
  goal: { page: "community", open: "edit" },
  layout: { page: "layout" },
  words: { page: "texts" },
  session: { page: "sessions", open: "edit" },
  map: { page: "maps", open: "edit" },
  pin: { page: "maps", open: "pin" },
  sponsor: { page: "sponsors", open: "edit" },
  question: { page: "joining", open: "edit" },
  reward: { page: "rewards", open: "edit" },
  souvenir: { page: "souvenirs", open: "edit" },
  shop: { page: "rewards", drawer: "shop", title: "rewards.shop" },
  desk: { page: "rewards", drawer: "desk", title: "rewards.desk.title" },
  prize: { page: "prizes", open: "edit" },
  questItem: { page: "prizes", open: "edit" },
  rules: { page: "prizes", drawer: "rules", title: "readiness.item.rules" },
};

const pageOf = (slug: string): Page | undefined => EVENT_PAGES.find((page) => page.slug === slug);

/** A page inside another one has no picture of its own: it takes that one's. */
const iconOf = (page: Page | undefined): IconName | undefined =>
  page === undefined ? undefined : isLink(page) ? page.icon : iconOf(pageOf(page.parent));

/** What the address opens over its page; nothing for a text that stands on the page itself. */
function opened({ open, drawer }: Written, id: string | null): string {
  if (drawer !== undefined) {
    return `?edit=${drawer}`;
  }
  return open === undefined || id === null ? "" : `?${open}=${id}`;
}

export type OneLanguageRow = Readonly<{
  key: string;
  title: string;
  /** The page it is on, when the title is not that page's name already. */
  page: string | null;
  icon: IconName | undefined;
  /** After the event's own address. */
  path: string;
}>;

/** What the organizer called it, in the page's language, else in the one it has; "" for what has no name of its own. */
const nameOf = ({ name }: OneLanguageThing, language: Language): string =>
  name?.[language] || name?.[otherLanguage(language)] || "";

/** One thing of the list as its row shows it: what it is called, its page, and the way there. */
export function oneLanguageRow(
  thing: OneLanguageThing,
  language: Language,
  t: Translate,
): OneLanguageRow {
  const { place, id } = thing;
  const written = WRITTEN[place];
  const page = pageOf(written.page);
  const label = page === undefined ? "" : t(page.label);
  const title = nameOf(thing, language) || (written.title === undefined ? label : t(written.title));
  return {
    key: `${place}:${id ?? ""}`,
    title,
    page: title === label ? null : label,
    icon: iconOf(page),
    path: `/${written.page}${opened(written, id)}`,
  };
}
