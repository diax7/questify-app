import { presetLayout, type EventStyle } from "@questify/shared";

/** The page of the app that shows best what a style is. */
export type StylePage = "town" | "podium" | "shop" | "places";

/** Read off what the style sets, so a new one needs nothing here: the ranking it draws, else what its bar puts first. */
export function pageOf({ preset, ranking }: EventStyle): StylePage {
  if (ranking.layout === "podium") return "podium";
  if (ranking.scores === "rank_only") return "places";
  const bar = presetLayout(preset)?.bar.order ?? [];
  return bar.indexOf("rewards") < bar.indexOf("quests") ? "shop" : "town";
}
