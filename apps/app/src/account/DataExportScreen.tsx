import type { LocalizedText } from "@questify/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { downloadMyData, type DataExportDeps } from "#src/account/data-export.ts";
import { dataModulesPresent, loadDataModules } from "#src/account/data-export-native.ts";
import { api } from "#src/api/app-session.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { useBusy } from "#src/auth/use-sign-in.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button, Problem } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { Note } from "#src/components/Note.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { capabilities } from "#src/platform/current.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";

const deps: DataExportDeps = {
  session: api.session,
  modulesPresent: dataModulesPresent,
  loadModules: loadDataModules,
  now: () => new Date(),
};

const DONE = capabilities.dataExport === "download" ? "dataExport.doneWeb" : "dataExport.done";

/** One button, and over it what came of the last tap. */
function Download() {
  const { t } = useI18n();
  const { busy, run } = useBusy();
  const [came, setCame] = useState<"shared" | "unavailable">();
  const [problem, setProblem] = useState<LocalizedText | null>(null);
  const start = async () => {
    setCame(undefined);
    setProblem(null);
    const result = await downloadMyData(deps);
    if (result.kind === "problem") setProblem(result.message);
    else setCame(result.kind);
  };
  return (
    <>
      <Problem problem={problem} />
      {came === undefined ? null : (
        <Note
          alert
          art={came === "shared" ? IDEA_ART.done : IDEA_ART.notice}
          text={t(came === "shared" ? DONE : "dataExport.unavailable")}
        />
      )}
      <Button
        label={t(busy ? "dataExport.working" : "dataExport.start")}
        busy={busy}
        disabled={came === "unavailable"}
        onPress={() => void run(start)}
      />
    </>
  );
}

/**
 * Settings → Download my data (FR-1418, T-708): that the file is private, then one button. The file goes to the share
 * sheet, or to the downloads of a browser, and the app keeps no copy.
 */
export function DataExportScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  const own = state.status === "signed_in";
  const page = { title: t("dataExport.title"), back: "/settings/account", scroll: true } as const;
  if (!own)
    return (
      <Screen {...page}>
        <ProfileGate />
      </Screen>
    );
  return (
    <Screen {...page} footer={<Download />}>
      <View style={s.picture}>
        <Art name="backpack" size={132} />
      </View>
      <AppText>{t("dataExport.private")}</AppText>
      <InfoTip info={t("dataExport.intro")} subject={t("me.fileHolds")}>
        <AppText variant="label">{t("me.fileHolds")}</AppText>
      </InfoTip>
    </Screen>
  );
}

const s = StyleSheet.create({ picture: { alignItems: "center", paddingVertical: 8 } });
