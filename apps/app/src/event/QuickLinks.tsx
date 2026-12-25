import type { MessageKey, QuickLink, QuickLinkIcon } from "@questify/shared";
import { IDEA_ART, TAB_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { Row, Rows } from "#src/components/Row.tsx";
import { useOpen } from "#src/event/HomeBlocks.tsx";
import { localIn, tapOutcome, type TapOutcome } from "#src/event/home-content.ts";
import type { Door } from "#src/event/home-order.ts";
import { Tile, Tiles } from "#src/event/Tiles.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** The picture for each icon an organizer can give a button (FR-1828). */
const PICTURES: Readonly<Record<QuickLinkIcon, ArtName>> = {
  calendar: IDEA_ART.agenda,
  map: TAB_ART.map,
  gift: "reward-gift",
  trophy: IDEA_ART.rankPrize,
  star: IDEA_ART.xp,
  compass: TAB_ART.explore,
  bolt: IDEA_ART.doublePoints,
  info: "amenity-info",
};

/** The two pages of an event that get a door by themselves. */
export const DOORS: Readonly<Record<Door, Readonly<{ art: ArtName; title: MessageKey }>>> = {
  agenda: { art: IDEA_ART.agenda, title: "agenda.title" },
  maps: { art: TAB_ART.map, title: "nav.map" },
};

export type Way = Readonly<{ link: QuickLink; outcome: TapOutcome }>;

/**
 * The organizer's buttons that lead somewhere: one to a page that is switched off is left out, and one to a page that is
 * known to be `empty`, as Home's own doors are (C-14).
 */
export const linksThatLead = (
  links: readonly QuickLink[],
  featureOn: (feature: string) => boolean,
  empty: readonly Door[],
): readonly Way[] =>
  links.flatMap((link) => {
    const outcome = tapOutcome(link.action, featureOn);
    return outcome === null || empty.some((door) => door === outcome.kind)
      ? []
      : [{ link, outcome }];
  });

/** The way to the places (FR-1828): the organizer's buttons, then the doors none of them leads to. One alone is a row. */
export function QuickLinks({
  links,
  doors,
}: Readonly<{ links: readonly Way[]; doors: readonly Door[] }>) {
  const { t, language } = useI18n();
  const open = useOpen();
  const ways = [
    ...links.map(({ link, outcome }) => ({
      art: PICTURES[link.icon],
      label: localIn(link.label, language),
      outcome,
    })),
    ...doors.map((door) => ({
      art: DOORS[door].art,
      label: t(DOORS[door].title),
      outcome: { kind: door } satisfies TapOutcome,
    })),
  ];
  const [only] = ways;
  if (only === undefined) return null;
  if (ways.length === 1)
    return (
      <Rows>
        <Row art={only.art} title={only.label} onPress={() => open(only.outcome)} />
      </Rows>
    );
  return (
    <Tiles>
      {ways.map(({ art, label, outcome }, at) => (
        // Two buttons may look and read alike: the place is what tells them apart.
        <Tile key={at} art={art} label={label} onPress={() => open(outcome)} />
      ))}
    </Tiles>
  );
}
