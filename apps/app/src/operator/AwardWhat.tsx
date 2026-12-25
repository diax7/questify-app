import { formatNumber } from "@questify/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { TAB_ART, questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Alarm, Field } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import {
  amountOf,
  capProblem,
  digitsOf,
  type AwardDraft,
  type AwardForm,
} from "#src/operator/award.ts";
import { Reasons } from "#src/operator/Reasons.tsx";

type Part = Readonly<{
  form: AwardForm;
  draft: AwardDraft;
  change: (next: Partial<AwardDraft>) => void;
}>;

/** The picture of a quest's kind; none from a server that does not say which it is. */
const kindArt = (type: string | null | undefined) =>
  typeof type === "string" ? questArt(type).icon : undefined;

/** The quest whose points are given; a tap opens the others. */
function PickQuest({ form, draft, change }: Part) {
  const { t, language } = useI18n();
  const [open, setOpen] = useState(false);
  const pays = (points: number) => t("operator.green", { points: formatNumber(points, language) });
  const quest = form.quests.find(({ id }) => id === draft.questId);
  const choose = t("operator.rotating.pick");
  return (
    <>
      <Rows>
        <Row
          art={kindArt(quest?.type) ?? TAB_ART.quests}
          title={quest === undefined ? choose : textIn(quest.title, language)}
          note={quest === undefined ? undefined : pays(quest.points)}
          onPress={() => setOpen(true)}
        />
      </Rows>
      <Sheet visible={open} title={choose} onClose={() => setOpen(false)}>
        <Rows>
          {form.quests.map(({ id, title, points, type }) => (
            <Row
              key={id}
              art={kindArt(type)}
              title={textIn(title, language)}
              note={pays(points)}
              selected={id === draft.questId}
              onPress={() => {
                change({ questId: id });
                setOpen(false);
              }}
            />
          ))}
        </Rows>
      </Sheet>
    </>
  );
}

/** What it is worth: some points, or a quest's own, with the limits in force (FR-310). */
export function AwardWhat({ form, draft, change }: Part) {
  const { t, language } = useI18n();
  const amount = amountOf(draft, form);
  const over = amount === undefined ? undefined : capProblem(amount, form);
  const number = (value: number) => formatNumber(value, language);
  const { capDay, capEach, leftToday } = form;
  return (
    <Section title={t("awards.what")}>
      {form.quests.length === 0 ? null : (
        <Segmented
          label={t("awards.what")}
          choices={[
            { id: "points", label: t("awards.somePoints") },
            { id: "quest", label: t("awards.aQuest") },
          ]}
          chosen={draft.mode}
          onChoose={(mode) => change({ mode })}
        />
      )}
      {draft.mode === "points" ? (
        <Field
          label={t("awards.amount")}
          keyboardType="number-pad"
          maxLength={6}
          value={draft.points}
          onChangeText={(typed) => change({ points: digitsOf(typed) })}
          style={s.amount}
        />
      ) : (
        <PickQuest form={form} draft={draft} change={change} />
      )}
      {over === undefined ? null : <Alarm text={t(over.key, over.params)} />}
      <View style={s.limits}>
        <AppText muted style={s.limit}>
          {t("operator.award.limitEach", { limit: number(capEach) })}
        </AppText>
        <AppText muted style={s.limit}>
          {t("operator.award.leftToday", { left: number(leftToday), day: number(capDay) })}
        </AppText>
      </View>
    </Section>
  );
}

const REASONS = ["crew.awardScan", "crew.awardHelped", "crew.awardChallenge"] as const;
/** Something else, in the operator's own words. */
const OWN = "reports.reason.other" as const;
const REASON_MAX = 300;

/** Why: one of the three usual reasons, or the operator's own words. The organizer reads it beside the points. */
export function AwardWhy({ draft, change }: Omit<Part, "form">) {
  const { t } = useI18n();
  const [own, setOwn] = useState(false);
  const usual = REASONS.find((key) => t(key) === draft.reason) ?? null;
  const choose = (id: string) => {
    const reason = REASONS.find((key) => key === id);
    setOwn(reason === undefined);
    change({ reason: reason === undefined ? "" : t(reason) });
  };
  return (
    <Section title={t("awards.reason")}>
      <Reasons
        label={t("awards.reason")}
        choices={[...REASONS, OWN].map((id) => ({ id, label: t(id) }))}
        chosen={own ? OWN : usual}
        onChoose={choose}
      />
      {own ? (
        <Field
          label={t("awards.reason")}
          autoFocus
          multiline
          maxLength={REASON_MAX}
          value={draft.reason}
          onChangeText={(reason) => change({ reason })}
          style={s.own}
        />
      ) : null}
    </Section>
  );
}

const s = StyleSheet.create({
  amount: { fontSize: 24, minHeight: 56, textAlign: "left", writingDirection: "ltr" },
  limits: { flexDirection: "row", flexWrap: "wrap", columnGap: 16 },
  limit: { fontSize: 14, lineHeight: 21 },
  own: { minHeight: 80, textAlignVertical: "top" },
});
