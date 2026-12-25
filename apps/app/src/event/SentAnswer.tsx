import { EXPEDITION as c } from "@questify/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Alarm } from "#src/components/Controls.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { Arriving } from "#src/event/OrganizerImage.tsx";
import { saveOnScreen } from "#src/event/photo-wall-api.ts";
import { OnScreenSwitch } from "#src/event/PhotoWall.tsx";
import type { OwnSubmission, PhotoChoice } from "#src/event/submissions.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { OwnWords } from "#src/operator/OwnWords.tsx";

/**
 * The player's own photo, whose link works for five minutes and is a new one on every read of the page: a photo that is
 * here stays, and one that did not come tries the next link. The drawing of its quest stands for one there is no link to.
 */
function OwnPhoto({ url, drawing }: Readonly<{ url: string | null | undefined; drawing: number }>) {
  const [link, setLink] = useState(url);
  const [failed, setFailed] = useState(false);
  if (url != null && url !== link && (failed || link == null)) {
    setLink(url);
    setFailed(false);
  }
  return url == null || link == null || failed ? (
    <Art name={questArt("submission").icon} size={drawing} />
  ) : (
    <Arriving address={link} resizeMode="cover" onLost={() => setFailed(true)} />
  );
}

/** What the player sent, as it went out: the photo as large as in the form, and the words. */
export function SentAnswer({ own }: Readonly<{ own: OwnSubmission }>) {
  const { t } = useI18n();
  const words = own.text ?? "";
  return (
    <View style={s.sent}>
      <AppText variant="label" accessibilityRole="header">
        {t("submission.label")}
      </AppText>
      {own.kind === "photo" ? (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={t("photo.preview")}
          style={s.photo}
        >
          <OwnPhoto url={own.photoUrl} drawing={96} />
        </View>
      ) : null}
      {words === "" ? null : <OwnWords text={words} />}
    </View>
  );
}

/**
 * Whether one photo already sent may stand on the big screen and the app's wall (T-504b, M6): its player decides at any
 * time, and it leaves both at once.
 */
export function PhotoSwitch({
  choice: { own, number },
  numbered,
  shown,
}: Readonly<{
  choice: PhotoChoice;
  /** There is more than one, so each says which photo it is about. */
  numbered: boolean;
  /** The photo itself stands right above. */
  shown: boolean;
}>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const [on, setOn] = useState(own.onScreen === true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const change = async (next: boolean) => {
    setOn(next);
    setBusy(true);
    const saved = await saveOnScreen(api.session, eventId, own.id, next);
    setBusy(false);
    setFailed(!saved);
    if (!saved) setOn(!next);
  };
  return (
    <Card tone="plain">
      <View style={s.row}>
        {shown ? null : (
          <View aria-hidden style={s.small}>
            <OwnPhoto url={own.photoSmallUrl ?? own.photoUrl} drawing={36} />
          </View>
        )}
        <View style={s.fill}>
          <OnScreenSwitch
            on={on}
            disabled={busy}
            label={numbered ? t("photoWall.switchNumbered", { number }) : undefined}
            onChange={(next) => void change(next)}
          />
        </View>
      </View>
      {failed ? <Alarm text={t("photoWall.saveFailed")} /> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  sent: { gap: 8 },
  // As in the form it was sent from (`PhotoField`).
  photo: {
    aspectRatio: 4 / 3,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: c.sand,
  },
  small: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: c.sand,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  fill: { flex: 1 },
});
