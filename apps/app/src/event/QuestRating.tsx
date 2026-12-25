import { EXPEDITION as c, type QuestThumb } from "@questify/shared";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Alarm } from "#src/components/Controls.tsx";
import { IconButton } from "#src/components/IconButton.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { fetchRating, ratingViewOf, sendRating, type RatingRead } from "#src/event/quest-rating.ts";
import type { Quest } from "#src/event/quests-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Fold } from "#src/motion/Fold.tsx";

/** What the player said about the quest until now, and saying it. */
function useThumb(questId: string, completed: boolean) {
  const [read, setRead] = useState<RatingRead | undefined>(undefined);
  /** The thumb on its way, which stays lit until its answer is there. */
  const [sent, setSent] = useState<QuestThumb | null>(null);
  const [failed, setFailed] = useState(false);
  const [thanks, setThanks] = useState(false);
  useEffect(() => {
    if (!completed) return undefined;
    let current = true;
    void fetchRating(api.session, questId).then((answer) => {
      if (current) setRead(answer);
    });
    return () => {
      current = false;
    };
  }, [questId, completed]);
  const send = async (thumb: QuestThumb) => {
    if (sent !== null) return;
    setSent(thumb);
    setFailed(false);
    const answer = await sendRating(api.session, questId, thumb);
    setSent(null);
    if (answer.kind === "network") {
      setFailed(true);
      return;
    }
    setRead(answer);
    // The thanks answer the thumb given a moment ago; a quest opened again with one stays quiet.
    setThanks(answer.kind === "rating" && thumb !== "skip");
  };
  return { asks: ratingViewOf(read) === "ask", sent, failed, thanks, send };
}

/**
 * The thumbs under a quest the player finished (FR-1211, FR-1623): only while the owner has ratings on for the event. It
 * never stands in the way, and a skip is remembered. `when` holds it back until it is its turn.
 */
export function QuestRating({
  quest,
  when = true,
}: Readonly<{ quest: Pick<Quest, "id" | "done">; when?: boolean }>) {
  const { t } = useI18n();
  const { asks, sent, failed, thanks, send } = useThumb(quest.id, quest.done > 0);
  return (
    <Fold open={when && (asks || thanks)}>
      <View style={s.box}>
        {thanks ? (
          <AppText variant="label" accessibilityRole="alert" style={s.thanks}>
            {t("rating.thanks")}
          </AppText>
        ) : (
          <View style={s.row}>
            <AppText variant="label" style={s.words}>
              {t("rating.prompt")}
            </AppText>
            <RoundButton
              icon="thumbs-up-outline"
              label={t("rating.up")}
              selected={sent === "up"}
              onPress={() => void send("up")}
            />
            <RoundButton
              icon="thumbs-down-outline"
              label={t("rating.down")}
              selected={sent === "down"}
              onPress={() => void send("down")}
            />
            <IconButton icon="close" label={t("rating.skip")} onPress={() => void send("skip")} />
          </View>
        )}
        {failed ? <Alarm text={t("rating.failed")} /> : null}
      </View>
    </Fold>
  );
}

const s = StyleSheet.create({
  box: {
    gap: 10,
    paddingVertical: 6,
    paddingStart: 16,
    paddingEnd: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.ivory,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  words: { flex: 1 },
  // As high as the row it takes the place of.
  thanks: { minHeight: 44, textAlignVertical: "center", textAlign: "center", lineHeight: 44 },
});
