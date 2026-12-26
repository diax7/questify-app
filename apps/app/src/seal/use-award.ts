import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { questsOf } from "#src/event/quest-list.ts";
import { findQuest } from "#src/event/quests-api.ts";
import { follow, type Receipt, type Taken } from "#src/seal/follow.ts";
import { sealKind } from "#src/seal/kind.ts";
import { useOffers } from "#src/seal/use-offers.ts";

/** A picture that does not come, as in a browser that has just lost its connection, holds nobody longer than this. */
export const PICTURE_BY_MS = 4000;

/** What a `SealPicture` loads, and whom it tells once that is done. */
export type WantedPicture = Readonly<{
  type: string | undefined;
  onReady: (type: string) => void;
}>;

/** The kind of seal to load: of the quest that was paid, else of the one at hand. A scan can end without a name. */
const wantedOf = (paid: Taken | null, known: string | undefined): string | undefined =>
  sealKind(paid?.award.quest, known) ?? (paid === null ? undefined : "");

/** Turns true once a page is known and its picture is there, or late without it, and stays so until it is put away. */
function useOpen(known: boolean, drawn: boolean): boolean {
  const [open, setOpen] = useState(false);
  // Nothing that a late list adds closes it again.
  if (open !== known && (drawn || !known)) setOpen(known);
  useEffect(() => {
    if (!known) return undefined;
    const timer = setTimeout(() => setOpen(true), PICTURE_BY_MS);
    return () => clearTimeout(timer);
  }, [known]);
  return open && known;
}

/**
 * What a screen where quests are finished holds: it hands every paying answer to `take`, whatever the kind, and shows
 * `taken` on a `SealStage` in place of what it had on the screen. `taken` comes once everything on that page is there,
 * its way on and its picture; until then what is on the screen stays and says that it is at work, so nobody ever sees a
 * page without its seal.
 */
export function useAward(
  eventId: string,
  /** The kind of quest this screen is about, as far as it knows, so the seal is loaded before it is won. */
  known?: string,
): Readonly<{
  taken: Taken | null;
  /** Something was paid, and its page is being made ready. */
  settling: boolean;
  /** For a `SealPicture`, anywhere on the screen. */
  picture: WantedPicture;
  take: (receipt: Receipt) => void;
  /** Puts the seal away, for a scanner or a game that goes on. */
  clear: () => void;
}> {
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState<Taken | null>(null);
  const [drawn, setDrawn] = useState<string | null>(null);
  const leave = useRef<() => void>(() => undefined);
  useEffect(() => () => leave.current(), []);
  const offers = useOffers();
  const type = wantedOf(paid, known);
  const taken = useOpen(paid !== null, drawn === type) ? paid : null;
  const take = useCallback(
    (receipt: Receipt) => {
      leave.current();
      setBusy(true);
      setPaid(null);
      const quest = findQuest(questsOf(eventId)?.categories ?? [], receipt.questId);
      leave.current = follow(api.session, eventId, { ...receipt, offered: offers(quest) }, setPaid);
    },
    [eventId, offers],
  );
  const clear = useCallback(() => {
    leave.current();
    setBusy(false);
    setPaid(null);
  }, []);
  return {
    taken,
    settling: busy && taken === null,
    picture: { type, onReady: setDrawn },
    take,
    clear,
  };
}
