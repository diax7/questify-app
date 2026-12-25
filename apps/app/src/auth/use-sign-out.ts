import { usePlayer } from "#src/auth/player.tsx";
import { signOutThen } from "#src/auth/sign-out.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { showAlert } from "#src/platform/alert.ts";

/** The press of a sign-out button, the same on every screen; `next` follows once nobody is signed in here. */
export function useSignOut(next: () => void): () => void {
  const { t } = useI18n();
  const { signOut } = usePlayer();
  const sayFailed = (again: () => void) =>
    showAlert(t("me.signOutFailed"), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.retry"), onPress: again },
    ]);
  return () => void signOutThen({ signOut: () => signOut(), sayFailed, next });
}
