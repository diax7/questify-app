"use client";

import { tierKey, type Language, type SponsorTier, type TeamSponsor } from "@questify/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveChange } from "#src/components/organizer/use-live-change.tsx";
import { useReadNow } from "#src/components/organizer/use-read-now.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readSponsors } from "#src/lib/analytics-reads.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { carried } from "#src/lib/quest-trail.ts";
import { movedBody } from "#src/lib/sponsor-form.ts";
import { intoTier, tierIn, tierKeys } from "#src/lib/sponsor-tiers.ts";
import { sponsorName } from "#src/lib/sponsors.ts";

type Order = readonly string[];

const byId = (sponsors: readonly TeamSponsor[], id: string): TeamSponsor | undefined =>
  sponsors.find((one) => one.id === id);

/**
 * The tier somebody gives a sponsor by hand: it stands on screen from the first moment, is saved once the sponsor is let
 * go, and goes back when it is refused or not wanted after all. While people play it asks first (ADR-891).
 */
export function useTierMoves({
  language,
  api,
  sponsors,
  refresh,
}: Readonly<{
  language: Language;
  api: string;
  sponsors: readonly TeamSponsor[];
  /** Reads the sponsors again. */
  refresh: () => Promise<void>;
}>) {
  const t = useTranslator(language);
  const { apply, dialog } = useLiveChange(language, api);
  const sponsorsNow = useReadNow(language, `${api}/sponsors`, readSponsors);
  const keys = useMemo(() => tierKeys(sponsors), [sponsors]);
  const [made, setMade] = useState<Order | null>(null);
  const [told, tell] = useState("");
  // The hand lets go before the last move has been drawn, and "Undo" may be pressed after the sponsor was edited.
  const latest = useRef<Order | null>(null);
  const now = useRef(sponsors);
  useEffect(() => {
    now.current = sponsors;
  });
  const show = (order: Order | null) => {
    latest.current = order;
    setMade(order);
  };

  const settled = async (answer: PostResult | null): Promise<void> => {
    // They are read again after a refusal too: somebody else may have taken the sponsor away.
    const read = refresh();
    if (answer === null) {
      tell("");
    } else {
      await read;
    }
    show(null);
  };
  const save = (id: string, tier: SponsorTier): void => {
    const known = byId(now.current, id);
    if (known === undefined) {
      show(null);
      return;
    }
    let before = known;
    apply({
      // Its name and its booth go along, as they are at that moment, and so does the tier it goes back to.
      asked: async () => {
        const all = await sponsorsNow();
        before = (all && byId(all, id)) ?? known;
        return all && { method: "PUT", path: `/sponsors/${id}`, payload: movedBody(before, tier) };
      },
      back: () => void save(id, before.tier),
      settled: (answer) => void settled(answer),
    });
  };
  /** Where it was let go counts by its tier only. */
  const settle = (id: string, tier: SponsorTier | undefined) => {
    const sponsor = byId(sponsors, id);
    if (sponsor === undefined || tier === undefined || tier === sponsor.tier) {
      show(null);
      return;
    }
    show(intoTier(keys, id, tier));
    tell(`${sponsorName(sponsor, language)}: ${t(tierKey(tier))}`);
    save(id, tier);
  };

  return {
    /** The order to draw. */
    keys: made ?? keys,
    told,
    /** In the hand, over another place. */
    move: (id: string, place: number) => show(carried(latest.current ?? keys, id, place)),
    /** Let go. */
    put: (id: string) => settle(id, tierIn(latest.current ?? keys, id)),
    /** Into another tier by its name: the keyboard's way. */
    into: settle,
    dialog,
  };
}

export type TierMoves = ReturnType<typeof useTierMoves>;
