import { router } from "expo-router";
import type { ReactNode } from "react";
import { usePlayer } from "#src/auth/player.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";

/**
 * What a page about the player shows until it has the profile: its outline while the profile is on its way, the way to
 * sign in for a visitor, or a retry when it could not be read. A failed read never pretends that nobody is signed in.
 * `outline` replaces the outline of a list for a page that looks different.
 */
export function ProfileGate({ outline }: Readonly<{ outline?: ReactNode }>) {
  const { state, reload } = usePlayer();
  const { t } = useI18n();
  if (state.status === "signed_out")
    return (
      <StateView
        pose="wave"
        title={t("me.signIn")}
        action={{ label: t("signIn.start"), onPress: () => router.push("/sign-in") }}
      />
    );
  if (state.status === "loading" || state.waiting === true)
    return <>{outline ?? <ListSkeleton />}</>;
  return <Failed onRetry={reload} />;
}
