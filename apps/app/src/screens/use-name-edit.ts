import { router, useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import type { Me } from "#src/auth/player.tsx";
import { useSaveProfile } from "#src/questify/use-save-profile.ts";
import { nameChangeAllowed, saveDisabled } from "#src/screens/edit-profile.ts";
import { isSaved } from "#src/screens/locker-draft.ts";

/** A new name while it is written. Once it is saved the page goes back to the profile, where it stands on the stage. */
export function useNameEdit(me: Me) {
  const [name, setName] = useState(me.username);
  const { busy, problem, saved, save, clear } = useSaveProfile();
  const looked = useIsFocused();
  useEffect(() => {
    if (!saved || !looked) return;
    if (router.canGoBack()) router.back();
    else router.replace("/profile");
  }, [saved, looked]);
  const allowed = nameChangeAllowed(me);
  const same = isSaved(me, { username: name });
  const fits =
    !same && !saveDisabled({ busy: false, allowed, username: name, current: me.username });
  const ready = fits && !busy;
  return {
    /** A name that has to stay is shown as it is, whatever was written before that was known. */
    name: allowed ? name : me.username,
    write: (typed: string) => {
      setName(typed);
      clear();
    },
    allowed,
    /** A new name stands there, about to be saved or on its way: from when the next one is possible is worth knowing. */
    fits,
    ready,
    busy,
    problem,
    changed: !same && !busy && allowed,
    save: () => {
      if (ready) void save({ username: name });
    },
  };
}
