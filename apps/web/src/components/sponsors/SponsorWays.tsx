"use client";

import {
  formatNumber,
  type Language,
  type MessageKey,
  type SponsorTagKind,
  type TeamSponsor,
} from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/sponsors/sponsors.module.css";
import type { EventSponsors } from "#src/components/sponsors/use-event-sponsors.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { pinNamed } from "#src/lib/map-pins.ts";
import { sponsorNames } from "#src/lib/map-signs.ts";
import { presentedBy, sponsorName } from "#src/lib/sponsors.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { TextLink } from "#src/ui/Text.tsx";

/** The word for one of each kind, and the address its own page opens it under. */
const KINDS: Readonly<Record<SponsorTagKind, Readonly<{ one: MessageKey; at: string }>>> = {
  quest: { one: "changeSets.target.quest", at: "/quests?edit=" },
  category: { one: "changeSets.target.category", at: "/quests?stage=" },
  reward: { one: "changeSets.target.reward", at: "/rewards?edit=" },
  souvenir: { one: "program.sponsor.souvenir", at: "/souvenirs?edit=" },
};

type Row = Readonly<{ language: Language; sponsor: TeamSponsor; here: EventSponsors }>;

/** The first thing a sponsor presents, by its kind and its name, and how many more there are. */
export function Presented({ language, sponsor, here: { choices, pages, unnamed } }: Row) {
  const t = useTranslator(language);
  const [first, ...rest] = presentedBy(sponsor, choices);
  const nameless = unnamed(sponsor);
  if (first === undefined) {
    return nameless === 0
      ? t("program.sponsor.presentsNone")
      : `${t("sponsors.tags.souvenirs")} · ${formatNumber(nameless, language)}`;
  }
  const more = rest.length + nameless;
  const { one, at } = KINDS[first.kind];
  return (
    <>
      <TextLink className={styles.way} href={`${pages}${at}${first.id}`}>
        {t(one)} · <bdi>{first.label}</bdi>
      </TextLink>
      {more === 0 ? null : <bdi dir="ltr"> +{formatNumber(more, language)}</bdi>}
    </>
  );
}

/** The way to a place on a map for a booth that has none: a small button, or a link in the line of a phone. */
function Placing({
  language,
  sponsor,
  here: { pages },
  narrow,
}: Row & Readonly<{ narrow: boolean }>) {
  const t = useTranslator(language);
  const action = t("program.sponsor.place");
  const href = `${pages}/maps?booth=${sponsor.id}`;
  const label = t("liveOps.rowAction", { action, name: sponsorName(sponsor, language) });
  return narrow ? (
    <TextLink className={styles.way} href={href} aria-label={label}>
      {action}
    </TextLink>
  ) : (
    <ButtonLink size="sm" href={href} aria-label={label}>
      {action}
    </ButtonLink>
  );
}

/**
 * A sponsor's booth, which leads to its pin, and the way to give it one while it stands on none of the event's maps. Both
 * are null where there is nothing to say; an event without a map has no place for it yet.
 */
export function useBooth(
  row: Row,
  narrow: boolean,
): Readonly<{ booth: ReactNode; place: ReactNode }> {
  const { language, sponsor, here } = row;
  const { maps = [], pages, changes } = here;
  const t = useTranslator(language);
  if (sponsor.booth === null) {
    return { booth: null, place: null };
  }
  const says = t("sponsors.boothLine", { booth: sponsor.booth });
  const pin = pinNamed(maps, sponsorNames(sponsor));
  if (pin === undefined) {
    const placing = changes && maps.length > 0;
    return { booth: says, place: placing ? <Placing {...row} narrow={narrow} /> : null };
  }
  return {
    booth: (
      <TextLink className={styles.way} href={`${pages}/maps?on=${pin.id}`}>
        <Icon name="pin" />
        {says}
      </TextLink>
    ),
    place: null,
  };
}
