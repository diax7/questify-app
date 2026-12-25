import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import type { PictureShare } from "#src/story/use-share-picture.ts";

/** The one button of a page: on to the next, and at the end what the picture is for. */
export function StoryFoot({
  ends,
  under,
  shared: { way, share, busy, failed },
  onNext,
}: Readonly<{
  ends: boolean;
  /** The dark that is left under the night in a large window. */
  under: number;
  shared: PictureShare;
  onNext: () => void;
}>) {
  const { t } = useI18n();
  return (
    <View style={[s.foot, { paddingBottom: under }]}>
      {ends ? <Shares way={way} share={share} busy={busy} failed={failed} /> : null}
      {ends ? null : <Button label={t("common.continue")} onPress={onNext} />}
    </View>
  );
}

function Shares({ way, share, busy, failed }: PictureShare) {
  const { t } = useI18n();
  if (way === null) return null;
  const saves = way === "save";
  return (
    <>
      {failed ? (
        <AppText variant="label" accessibilityRole="alert" style={s.failed}>
          {t(saves ? "town.saveFailed" : "recap.shareFailed")}
        </AppText>
      ) : null}
      <Button
        label={t(saves ? "town.savePicture" : "recap.share")}
        busy={busy}
        onPress={() => void share()}
      />
    </>
  );
}

const s = StyleSheet.create({
  foot: { gap: 10 },
  failed: { textAlign: "center" },
});
