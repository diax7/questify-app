import type { CurrencyIcon } from "#src/config/terms";
import type { AccentKey } from "#src/design/accents";
import { sameLayout, type EventLayout, type LayoutList } from "#src/layout/layout";
import type { Celebration, EventLooks } from "#src/layout/looks";
import { applyPreset, presetLayout } from "#src/layout/presets";

/**
 * One press that sets everything about an event's look at once: colour, coin, arrangement, ranking and celebration. Its
 * name is the dashboard's word for its `id`, which only the dashboard shows.
 */
export type EventStyle = Readonly<{
  id: "lantern" | "race" | "souk" | "calm";
  accent: AccentKey | null;
  icon: CurrencyIcon;
  /** The approved arrangement (`LAYOUT_PRESETS`) the bar and Home take. */
  preset: string;
  ranking: EventLooks["ranking"];
  celebration: Celebration;
}>;

/**
 * The styles the Questify team offers. They are data in the reviewed code, like the arrangements they name: an event stores
 * what a style set, never the style, so a retired one leaves every event that used it as it was.
 */
export const EVENT_STYLES: readonly EventStyle[] = [
  {
    id: "lantern",
    accent: null,
    icon: "coin",
    preset: "classic",
    ranking: { layout: "list", scores: "shown" },
    celebration: "classic",
  },
  {
    id: "race",
    accent: "ember",
    icon: "star",
    preset: "play_first",
    ranking: { layout: "podium", scores: "shown" },
    celebration: "festive",
  },
  {
    id: "souk",
    accent: "honey",
    icon: "gem",
    preset: "prizes_first",
    ranking: { layout: "list", scores: "shown" },
    celebration: "festive",
  },
  {
    id: "calm",
    accent: "lagoon",
    icon: "leaf",
    preset: "essentials",
    ranking: { layout: "list", scores: "rank_only" },
    celebration: "calm",
  },
];

/** The part of an event a style sets. Words, pictures and the organizer's own cards are never in it. */
export type Styled = Readonly<{
  accent: AccentKey | null;
  icon: CurrencyIcon;
  layout: EventLayout;
}>;

const showing = <K extends string>(list: LayoutList<K>, key: K): LayoutList<K> => ({
  order: list.order,
  hidden: list.hidden.filter((item) => item !== key),
});

/**
 * An event's look after one press on a style. The bar, Home's blocks and the looks a style names are replaced; the
 * organizer's cards and words, and how Quests and the shop are drawn, stay as they were. No style hides the Rewards tab or
 * the sponsors, whatever its arrangement does: a new event has neither prizes nor sponsors when its style is chosen, and
 * nothing would tell the organizer later that players cannot find them.
 */
export function applyStyle(current: Styled, style: EventStyle): Styled {
  const preset = presetLayout(style.preset);
  const layout = preset === undefined ? current.layout : applyPreset(current.layout, preset);
  return {
    accent: style.accent,
    icon: style.icon,
    layout: {
      ...layout,
      bar: showing(layout.bar, "rewards"),
      home: showing(layout.home, "sponsors"),
      looks: { ...layout.looks, ranking: style.ranking, celebration: style.celebration },
    },
  };
}

/** The style an event's look is exactly, or null once the organizer changed anything a style sets. */
export function matchingStyle(current: Styled): EventStyle | null {
  return (
    EVENT_STYLES.find((style) => {
      const styled = applyStyle(current, style);
      return (
        styled.accent === current.accent &&
        styled.icon === current.icon &&
        sameLayout(styled.layout, current.layout)
      );
    }) ?? null
  );
}
