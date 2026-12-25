import type { LocalizedText, ProfilePatch } from "@questify/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthedResult } from "#src/api/session.ts";
import { isRefused } from "#src/auth/player-state.ts";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { showAlert } from "#src/platform/alert.ts";
import { stillWished, wishFor, type Wish } from "#src/questify/wishes.ts";
import { saveProblem } from "#src/screens/edit-profile.ts";
import { isSaved } from "#src/screens/locker-draft.ts";

/** Whether the part that asked is still there to say what came of it. */
function useHere() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return here;
}

/**
 * Saves a change of the player's profile, the same way from the locker, from "Wear it now" and for a new name. What counts
 * is the profile itself: once it holds what was asked for, that is saved, also when the answer got lost on its way. A
 * change that failed is never lost in silence: whoever has gone on by then is told where they are, unless they have asked
 * for something else since. Nobody else who has signed in here meanwhile hears of it.
 */
export function useSaveProfile() {
  const { t, language } = useI18n();
  const { state, known, change } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  const [asked, setAsked] = useState<ProfilePatch | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<LocalizedText | null>(null);
  /** The profile as it was when an answer got lost and it could not be read again either. */
  const [lost, setLost] = useState<Me | undefined>(undefined);
  const here = useHere();

  /** Does this with what is left of a wish, as long as anything is. */
  const withRest = (wish: Wish, work: (rest: ProfilePatch) => void): void => {
    const rest = stillWished(wish, known()?.id);
    if (Object.keys(rest).length > 0) work(rest);
  };

  const tell = (answer: AuthedResult, wish: Wish): void => {
    const why = saveProblem(answer);
    if (here.current) return setProblem(why);
    const again = () => withRest(wish, (rest) => void save(rest));
    showAlert(
      why[language],
      undefined,
      isRefused(answer)
        ? [{ text: t("common.close"), style: "cancel" }]
        : [
            { text: t("common.cancel"), style: "cancel" },
            { text: t("common.retry"), onPress: again },
          ],
    );
  };

  async function save(patch: ProfilePatch): Promise<void> {
    const wish = wishFor(known()?.id, patch);
    setAsked(patch);
    setBusy(true);
    setProblem(null);
    setLost(undefined);
    const { answer, settled } = await change(patch);
    setBusy(false);
    const now = known();
    if (now === undefined || now.id !== wish.by || isSaved(now, patch)) return;
    if (!settled) setLost(now);
    if (answer.kind !== "ok") withRest(wish, () => tell(answer, wish));
  }

  return {
    busy,
    problem,
    saved: asked !== null && me !== undefined && isSaved(me, asked),
    /** Nobody can say yet whether the change arrived. */
    unsure: lost !== undefined && lost === me,
    save,
    /** The person goes on: what was said about the last change is over. */
    clear: useCallback(() => {
      setAsked(null);
      setProblem(null);
    }, []),
  };
}
