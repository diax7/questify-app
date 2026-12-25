"use client";

import { tierKey, type Language, type SponsorTier, type TeamSponsor } from "@questify/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "#src/components/ConfirmDialog.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { carried } from "#src/lib/quest-trail.ts";
import { movedBody } from "#src/lib/sponsor-form.ts";
import { intoTier, tierIn, tierKeys } from "#src/lib/sponsor-tiers.ts";
import { sponsorName } from "#src/lib/sponsors.ts";
import { useToast } from "#src/ui/Toast.tsx";

type Order = readonly string[];
type Move = Readonly<{ id: string; tier: SponsorTier }>;

/**
 * The tier somebody gives a sponsor by hand: it stands on screen from the first moment, is saved once the sponsor is let
 * go, and goes back when it is refused or not wanted after all. While people play it asks first (ADR-891).
 */
export function useTierMoves({
  language,
  api,
  sponsors,
  refresh,
  live,
}: Readonly<{
  language: Language;
  api: string;
  sponsors: readonly TeamSponsor[];
  /** Reads the sponsors again. */
  refresh: () => Promise<void>;
  live: boolean;
}>) {
  const t = useTranslator(language);
  const { saved } = useToast();
  const { busy, send } = useChange(language, api);
  const keys = useMemo(() => tierKeys(sponsors), [sponsors]);
  const [made, setMade] = useState<Order | null>(null);
  const [asked, setAsked] = useState<Move | null>(null);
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

  const save = async ({ id, tier }: Move): Promise<void> => {
    const sponsor = now.current.find((one) => one.id === id);
    if (sponsor !== undefined) {
      const payload = movedBody(sponsor, tier);
      if ((await send({ method: "PUT", path: `/sponsors/${id}`, payload })) !== null) {
        // What was asked about has no way back beside it.
        saved(live ? undefined : () => void save({ id, tier: sponsor.tier }));
      }
      await refresh();
    }
    show(null);
  };
  /** Where it was let go counts by its tier only. */
  const settle = (id: string, tier: SponsorTier | undefined) => {
    const sponsor = sponsors.find((one) => one.id === id);
    if (sponsor === undefined || tier === undefined || tier === sponsor.tier) {
      show(null);
      return;
    }
    show(intoTier(keys, id, tier));
    tell(`${sponsorName(sponsor, language)}: ${t(tierKey(tier))}`);
    if (live) {
      setAsked({ id, tier });
    } else {
      void save({ id, tier });
    }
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
    dialog:
      asked === null ? null : (
        <ConfirmDialog
          language={language}
          title={t("quests.liveTitle")}
          body={t("quests.liveBody")}
          confirmLabel={t("studio.save.forPlayers")}
          noteLabel={null}
          busy={busy}
          cancel={() => {
            setAsked(null);
            show(null);
            tell("");
          }}
          confirm={() => void save(asked).then(() => setAsked(null))}
        />
      ),
  };
}

export type TierMoves = ReturnType<typeof useTierMoves>;
