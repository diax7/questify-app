import { useState } from "react";
import { api } from "#src/api/app-session.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { showAlert } from "#src/platform/alert.ts";
import { setBlocked } from "#src/questify/blocks-api.ts";

/**
 * Blocking a player and taking it back (FR-1415, T-705). Blocking is asked once (ADR-063), with what it does; taking it
 * back needs no question. `onChange` hears of it only once the server has saved it.
 */
export function useBlock(username: string, onChange: (blocked: boolean) => void) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const save = async (blocked: boolean) => {
    setBusy(true);
    const saved = await setBlocked(api.session, username, blocked);
    setBusy(false);
    if (saved) onChange(blocked);
    else showAlert(t("block.failed"));
  };
  const ask = () =>
    showAlert(t("block.action"), t("block.confirm", { name: isolatedLtr(`@${username}`) }), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("block.action"), style: "destructive", onPress: () => void save(true) },
    ]);
  return { busy, ask, undo: () => void save(false) };
}
