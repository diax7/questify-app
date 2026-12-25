import { formatNumber } from "@questify/shared";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { useSignal } from "#src/api/signal.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { amountOf, canAward, type AwardDraft, type AwardForm } from "#src/operator/award.ts";
import { AwardWhat, AwardWhy } from "#src/operator/AwardWhat.tsx";
import { AwardWho, type Chosen } from "#src/operator/AwardWho.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { OwnWords } from "#src/operator/OwnWords.tsx";
import { Person } from "#src/operator/Person.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import { Tool } from "#src/operator/Tool.tsx";
import { useAward } from "#src/operator/use-award.ts";
import { Answered, useAnswer, type Say } from "#src/operator/use-answer.tsx";

/** The award said back before it is made: to whom, how many, what for (F-196). It cannot be taken back here. */
function Confirm({
  visible,
  who,
  draft,
  form,
  busy,
  onClose,
  onConfirm,
}: Readonly<{
  visible: boolean;
  who: Chosen | null;
  draft: AwardDraft;
  form: AwardForm;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}>) {
  const { t, language } = useI18n();
  const lost = useSignal() === "lost";
  const amount = formatNumber(amountOf(draft, form) ?? 0, language);
  const points = t("operator.green", { points: amount });
  const quest =
    draft.mode === "quest" ? form.quests.find(({ id }) => id === draft.questId) : undefined;
  const about = quest === undefined ? undefined : textIn(quest.title, language);
  return (
    <Sheet
      visible={visible}
      title={t("awards.confirmTitle")}
      busy={busy}
      onClose={onClose}
      footer={
        <Button
          tall={56}
          label={t("crew.awardNow", { points })}
          busy={busy}
          disabled={lost}
          onPress={onConfirm}
        />
      }
    >
      {who === null ? null : <Person row player={who.player} about={about} />}
      <AppText variant="display" style={s.points}>
        {points}
      </AppText>
      <OwnWords text={draft.reason.trim()} style={s.reason} />
    </Sheet>
  );
}

/**
 * An award by hand (FR-308 to FR-310, OPERATOR_MODE 3.5) on one page: who, what, why, and one button. The limits stand
 * beside the amount; the server checks them again.
 */
function Award() {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const { quest } = useLocalSearchParams<{ quest?: string }>();
  const { say, over } = useAnswer();
  const [asking, setAsking] = useState(false);
  /** Any answer closes the question, also one that comes while it is asked again. */
  const tell: Say = (...answer) => {
    setAsking(false);
    say(...answer);
  };
  const { page, form, draft, change, who, setWho, busy, waits, award } = useAward(quest, tell);
  const lost = useSignal() === "lost";
  const ready = form !== null && canAward(who?.found ?? null, draft, form);
  return (
    <Answered over={over}>
      <Screen
        title={t("operator.award.title")}
        back={`/operator/${eventId}/tools`}
        scroll
        pull={page}
        footer={
          form === null ? undefined : (
            <Button
              tall={56}
              label={t("awards.award")}
              busy={ready && waits}
              disabled={lost || !ready}
              onPress={() => setAsking(true)}
            />
          )
        }
      >
        <Tool read={page} art="op-award">
          {(data) => (
            <>
              {data.live ? null : (
                <Note alert art="gate-closed" text={t("operator.award.notLive")} />
              )}
              <AwardWho chosen={who} choose={setWho} />
              <AwardWhat form={data} draft={draft} change={change} />
              <AwardWhy draft={draft} change={change} />
              <Confirm
                visible={asking}
                who={who}
                draft={draft}
                form={data}
                busy={busy}
                onClose={() => setAsking(false)}
                onConfirm={() => {
                  if (who !== null) void award(who);
                }}
              />
            </>
          )}
        </Tool>
      </Screen>
    </Answered>
  );
}

/** Locked while practice mode is on (ADR-250): this tool writes real records. */
export default function AwardScreen() {
  const { eventId } = useOperator();
  return (
    <PracticeLocked title="operator.award.title" back={`/operator/${eventId}/tools`}>
      <Award />
    </PracticeLocked>
  );
}

const s = StyleSheet.create({
  points: { fontSize: 48, lineHeight: 62 },
  reason: { fontSize: 16, lineHeight: 25 },
});
