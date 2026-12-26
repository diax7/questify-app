import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Alarm } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Note } from "#src/components/Note.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { SendButton } from "#src/event/SendButton.tsx";
import { useSending } from "#src/event/sending.ts";
import { fetchShare, sendShare, shareText, type ShareView } from "#src/event/survey-share.ts";
import { useRefusal } from "#src/event/use-refusal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { canShare, openShareSheet } from "#src/platform/share.ts";
import { useRead } from "#src/questify/use-read.ts";

/** The organizer's message as it will be sent; its link is shown as text and never opened by the app. */
function Message({ message, link }: Readonly<{ message: string; link: string | null }>) {
  const { t } = useI18n();
  return (
    <Card tone="plain">
      <View
        accessible
        accessibilityLabel={`${t("play.share.message")} ${shareText(message, link)}`}
        style={s.message}
      >
        <AppText own>{message}</AppText>
        {link === null ? null : (
          <AppText muted style={s.link}>
            {link}
          </AppText>
        )}
      </View>
    </Card>
  );
}

function Sharing({ quest, onPaid, onRefused, view }: EntryProps & Readonly<{ view: ShareView }>) {
  const { t, language } = useI18n();
  const { busy, send } = useSending();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  // From then on only the payment is open, whatever came in its way: nobody has to send it to their friends again.
  const [shared, setShared] = useState(false);
  const { refuse, ...refusal } = useRefusal();
  const message = textIn(view.message, language);
  const pay = async () => {
    const answer = await send("share", (key) => sendShare(api.session, quest.id, key));
    if (answer === null) return;
    if (answer.kind === "voted") {
      onPaid(answer);
      return;
    }
    refuse(answer);
    onRefused(answer);
  };
  const share = async () => {
    setOpen(true);
    const end = await openShareSheet(shareText(message, view.link));
    setOpen(false);
    setFailed(end === "failed");
    if (end !== "shared") return;
    setShared(true);
    await pay();
  };
  const press = () => {
    setFailed(false);
    refuse(null);
    void (shared ? pay() : share());
  };
  if (!canShare()) return <Note art={IDEA_ART.device} text={t("quests.needsApp")} />;
  return (
    <>
      <Message message={message} link={view.link} />
      {failed ? <Alarm text={t("play.share.failed")} /> : null}
      <SendButton
        refusal={refusal}
        label={t(shared ? "common.retry" : "play.share.send")}
        busy={busy}
        disabled={open}
        onPress={press}
      />
    </>
  );
}

/**
 * A share quest (FR-220, ADR-034): the organizer's message goes to the phone's own share sheet, where the player picks
 * the app and the people; it is paid once that sheet says it was shared.
 */
export function ShareEntry(entry: EntryProps) {
  const { quest } = entry;
  const read = useRead(async () => (await fetchShare(api.session, quest.id)) ?? null, [quest.id]);
  if (quest.state !== "open") return null;
  return (
    <Loaded read={read} size="section" rows={2}>
      {(view) => (view.done ? null : <Sharing {...entry} view={view} />)}
    </Loaded>
  );
}

const s = StyleSheet.create({
  message: { gap: 6 },
  link: { writingDirection: "ltr" },
});
