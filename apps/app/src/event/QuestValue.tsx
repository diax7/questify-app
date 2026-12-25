import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { StyleSheet } from "react-native";
import { Amount } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import type { Quest } from "#src/event/quests-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** What a quest pays, or paid. One that is worth nothing says nothing: no number and no coin. */
export function QuestValue({ quest }: Readonly<{ quest: Quest }>) {
  const { language, t } = useI18n();
  const paid = quest.state === "done";
  const value = paid ? quest.earned : quest.points;
  if (value <= 0) return null;
  const points = formatNumber(value, language);
  if (paid)
    return (
      <AppText variant="label" style={s.earned}>
        {t("trail.earned", { points })}
      </AppText>
    );
  const each = quest.quizMaxPoints === undefined ? "play.quiz.perAnswer" : "play.quiz.maximum";
  const amount = quest.type === "quiz" ? t(each, { points }) : points;
  return <Amount amount={amount} form="compact" variant="label" />;
}

const s = StyleSheet.create({ earned: { color: c.pine } });
