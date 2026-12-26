"use client";

import {
  SPONSOR_MEDALS,
  SPONSOR_TIERS,
  tierKey,
  type Language,
  type SponsorTier,
  type TeamSponsor,
} from "@questify/shared";
import { useEffect, useRef, type CSSProperties } from "react";
import { useCarry } from "#src/components/design/use-carry.ts";
import { SponsorMark } from "#src/components/sponsors/SponsorMark.tsx";
import { Presented, useBooth } from "#src/components/sponsors/SponsorWays.tsx";
import styles from "#src/components/sponsors/sponsors.module.css";
import type { EventSponsors } from "#src/components/sponsors/use-event-sponsors.ts";
import type { TierMoves } from "#src/components/sponsors/use-tier-moves.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { stageKey } from "#src/lib/quest-trail.ts";
import { tiersAround } from "#src/lib/sponsor-tiers.ts";
import { sponsorName } from "#src/lib/sponsors.ts";
import { useNarrow } from "#src/lib/use-wide.ts";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";

/** What a sponsor opens and holds in its menu; the page decides. */
export type SponsorParts = Readonly<{
  here: EventSponsors;
  /** The sponsor whose drawer is open. */
  current: string | null;
  hrefOf: (sponsor: TeamSponsor) => string | undefined;
  menuOf: (sponsor: TeamSponsor) => MenuItems;
  /** One more sponsor in a tier; left out while none can be added. */
  add: ((tier: SponsorTier) => void) | undefined;
}>;

type Grip = ReturnType<ReturnType<typeof useCarry>["grip"]> | undefined;

/** The mark of a sponsor, and the handle it is carried by. */
function Carried({
  language,
  sponsor,
  name,
  grip,
}: Readonly<{ language: Language; sponsor: TeamSponsor; name: string; grip: Grip }>) {
  const t = useTranslator(language);
  return (
    <>
      <SponsorMark name={name} logo={sponsor.logo} />
      {grip === undefined ? null : (
        <span
          aria-hidden="true"
          className={styles.grip}
          title={t("layout.drag", { item: name })}
          {...grip}
        >
          <Icon name="grip" />
        </span>
      )}
    </>
  );
}

/** The medal of a tier in its own metal, or a plain ring where it has none. */
function TierMedal({ tier }: Readonly<{ tier: SponsorTier }>) {
  const metal = SPONSOR_MEDALS[tier];
  return (
    <span
      aria-hidden="true"
      className={styles.medal}
      data-metal={metal === null ? undefined : tier}
      style={
        metal === null
          ? undefined
          : ({
              "--light": metal.light,
              "--shade": metal.shade,
              "--rim": metal.rim,
            } as CSSProperties)
      }
    />
  );
}

/** A tier: its name, and the way to one more sponsor in it. */
function TierBand({
  language,
  tier,
  add,
}: Readonly<{ language: Language; tier: SponsorTier; add: SponsorParts["add"] }>) {
  const t = useTranslator(language);
  const name = t(tierKey(tier));
  return (
    <li className={styles.tier}>
      <TierMedal tier={tier} />
      <h2>{name}</h2>
      {add === undefined ? null : (
        <IconButton
          changes
          icon="plus"
          label={`${t("studio.empty.sponsors.action")}: ${name}`}
          onClick={() => add(tier)}
        />
      )}
    </li>
  );
}

/** A sponsor: its logo, what it presents, and its booth with the way to it on the map. */
function SponsorRow({
  language,
  sponsor,
  grip,
  menu,
  parts: { here, current, hrefOf },
}: Readonly<{
  language: Language;
  sponsor: TeamSponsor;
  grip: Grip;
  menu: MenuItems;
  parts: SponsorParts;
}>) {
  const name = sponsorName(sponsor, language);
  const row = { language, sponsor, here };
  // Beside a logo a phone has room for the name alone: there the booth goes on where the line under it ends.
  const narrow = useNarrow();
  const { booth, place } = useBooth(row, narrow);
  const presented = <Presented {...row} />;
  return (
    <ListRow
      language={language}
      title={name}
      href={hrefOf(sponsor)}
      picture={<Carried language={language} sponsor={sponsor} name={name} grip={grip} />}
      facts={narrow ? [presented, booth, place] : [presented]}
      figure={narrow ? undefined : booth}
      action={narrow ? undefined : place}
      menu={menu}
      current={current === sponsor.id}
    />
  );
}

/** A row that was moved from its menu keeps the focus on it: the browser lets go of what is taken to another place. */
function useFocusOnMoved() {
  const box = useRef<HTMLDivElement>(null);
  const moved = useRef<string | null>(null);
  useEffect(() => {
    const name = moved.current;
    if (name === null) {
      return;
    }
    moved.current = null;
    [...(box.current?.querySelectorAll<HTMLElement>("button[aria-haspopup]") ?? [])]
      .find((button) => button.getAttribute("aria-label") === name)
      ?.focus();
  });
  return {
    box,
    follow: (menu: string) => {
      moved.current = menu;
    },
  };
}

/**
 * The event's sponsors under their tiers, the highest first, as players and the big screen order them (OD-37, FR-1307).
 * One is carried into another tier by its handle, or moved from its menu, which is the keyboard's way.
 */
export function TierList({
  language,
  sponsors,
  moves,
  parts,
}: Readonly<{
  language: Language;
  sponsors: readonly TeamSponsor[];
  moves: TierMoves;
  parts: SponsorParts;
}>) {
  const t = useTranslator(language);
  const { box, follow } = useFocusOnMoved();
  const { keys, move, put, into } = moves;
  const { order, grip, slide } = useCarry({ list: box, keys, move, put });
  const moving = !useReadOnly() && parts.here.changes;
  const tiers = new Map<string, SponsorTier>(SPONSOR_TIERS.map((tier) => [stageKey(tier), tier]));
  const byId = new Map(sponsors.map((sponsor) => [sponsor.id, sponsor]));
  const go = (sponsor: TeamSponsor, tier: SponsorTier) => () => {
    slide();
    follow(t("studio.row.moreFor", { title: sponsorName(sponsor, language) }));
    into(sponsor.id, tier);
  };
  const orderMenu = (sponsor: TeamSponsor): MenuItems => {
    const { above, below } = tiersAround(sponsor.tier);
    return [
      moving &&
        above !== undefined && {
          label: `${t("design.up")}: ${t(tierKey(above))}`,
          icon: "arrowUp",
          select: go(sponsor, above),
        },
      moving &&
        below !== undefined && {
          label: `${t("design.down")}: ${t(tierKey(below))}`,
          icon: "arrowDown",
          select: go(sponsor, below),
        },
    ];
  };
  const drawn = order.map((key) => {
    const tier = tiers.get(key);
    if (tier !== undefined) {
      return <TierBand key={key} language={language} tier={tier} add={parts.add} />;
    }
    const sponsor = byId.get(key);
    if (sponsor === undefined) {
      return null;
    }
    return (
      <SponsorRow
        key={key}
        language={language}
        sponsor={sponsor}
        grip={moving ? grip(key) : undefined}
        menu={[...orderMenu(sponsor), ...parts.menuOf(sponsor)]}
        parts={parts}
      />
    );
  });
  return (
    <div ref={box} className={styles.tiers} data-moving={moving ? "" : undefined}>
      <List ordered label={t("sponsors.page.title")}>
        {drawn}
      </List>
      <ScreenReaderOnly>
        <span role="status">{moves.told}</span>
      </ScreenReaderOnly>
    </div>
  );
}
