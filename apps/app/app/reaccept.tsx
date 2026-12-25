import { MESSAGES, type LocalizedText } from "@questify/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { api } from "#src/api/app-session.ts";
import { TermsAgain, TermsLinks } from "#src/auth/TermsLinks.tsx";
import { cardAfter } from "#src/auth/after-sign-in.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { useSignOut } from "#src/auth/use-sign-out.ts";
import { useTerms } from "#src/auth/use-terms.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Arrival } from "#src/components/Arrival.tsx";
import { Button, Problem } from "#src/components/Controls.tsx";
import { useSceneRoom } from "#src/components/arrival-room.ts";
import { versionsFrom } from "#src/config/remote.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { GateScene } from "#src/join/GateScene.tsx";

/** Accepting the versions in force, for a player who is signed in already. */
function useAccept() {
  const params = useLocalSearchParams();
  const terms = useTerms();
  const { reload } = usePlayer();
  const [problem, setProblem] = useState<LocalizedText | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (): Promise<LocalizedText | null> => {
    const versions = await terms.ready();
    if (versions === undefined) return null;
    const answer = await api.session.request({
      method: "POST",
      path: "/v1/me/acceptances",
      body: versions,
    });
    if (answer.kind === "ok") {
      await reload();
      router.replace(cardAfter(params) ?? "/");
      return null;
    }
    // The versions changed again since this screen loaded them: show the new ones (T-110).
    if (answer.kind === "error" && answer.code === "acceptance_required") {
      terms.renew(versionsFrom(answer.details["documents"]));
      return MESSAGES["signIn.versionsChanged"];
    }
    return answer.kind === "error" ? answer.message : MESSAGES["join.network"];
  };

  const accept = async () => {
    setBusy(true);
    setProblem(null);
    setProblem(await send());
    setBusy(false);
  };
  return { terms, problem, busy, accept: () => void accept() };
}

/**
 * A new version of the terms or the privacy policy (FR-1705): shown on launch before anything else, until the player
 * accepts the versions in force (`POST /v1/me/acceptances`). Then the card they came for opens, or the app as always.
 * Signing out is the other way out.
 */
export default function ReacceptScreen() {
  const { t } = useI18n();
  const signOut = useSignOut(() => router.replace("/"));
  const room = useSceneRoom();
  const { terms, problem, busy, accept } = useAccept();
  return (
    <Arrival
      title={t("signIn.consentTitle")}
      scene={{ room, picture: <GateScene room={room} /> }}
      footer={
        <>
          {terms.failed ? (
            <TermsAgain read={terms.read} />
          ) : (
            <>
              <TermsLinks />
              <Button label={t("signIn.accept")} busy={busy} onPress={accept} />
            </>
          )}
          <Button kind="text" label={t("signOut.confirm")} onPress={signOut} />
        </>
      }
    >
      {problem === null ? (
        <AppText style={{ textAlign: "center" }}>{t("signIn.versionsChanged")}</AppText>
      ) : (
        <Problem problem={problem} />
      )}
    </Arrival>
  );
}
