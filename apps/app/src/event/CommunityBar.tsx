import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { CountingNumber } from "#src/components/motion.tsx";
import { Tag } from "#src/components/Tag.tsx";
import {
  MEASURE_KEYS,
  lineOf,
  markerOf,
  rewardText,
  type CommunityCard,
  type CommunityStep,
} from "#src/event/community.ts";
import { EndsTag, useClockFor } from "#src/event/EndsTag.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

/** How long it still runs, that the last points are being counted, or how it ended. */
function TimeTag({ card, zone }: Readonly<{ card: CommunityCard; zone: string }>) {
  const { t } = useI18n();
  const now = useClockFor(card.status === "running" ? card.endsAt : null);
  const line = lineOf(card, now);
  if (line.kind === "reached")
    return <Tag tone="good" icon="checkmark" label={t("community.reached")} />;
  if (line.kind === "missed") return <Tag label={t("community.notReached")} />;
  if (line.kind === "counting")
    return <Tag icon="hourglass-outline" label={t("community.counting")} />;
  return <EndsTag endsAt={card.endsAt} now={now} zone={zone} />;
}

/** One step of the goal: what it opens for everyone, with a check once it is reached. */
function Step({ step, card }: Readonly<{ step: CommunityStep; card: CommunityCard }>) {
  const { t, language } = useI18n();
  const reached = step.reachedAt !== null;
  const reward = rewardText(step, card.paidTo === "everyone", t, language);
  if (reward === null) return null;
  return (
    <View style={s.step}>
      <Ionicons
        name={reached ? "checkmark-circle" : "ellipse-outline"}
        size={18}
        color={reached ? c.pine : c.leather}
        aria-hidden={!reached}
        accessibilityLabel={reached ? t("community.reached") : undefined}
      />
      <AppText muted={!reached} style={s.words}>
        {t("community.step", { threshold: formatNumber(step.threshold, language), reward })}
      </AppText>
    </View>
  );
}

/** The bar with a notch at every step on the way; it fills from the side the language starts on. */
function Bar({ card, said }: Readonly<{ card: CommunityCard; said: string }>) {
  const { t } = useI18n();
  return (
    <View>
      <Meter
        value={card.progress}
        goal={card.target}
        height={16}
        label={`${t("community.bar")}: ${said}`}
      />
      {card.steps
        .filter((step) => !step.isGoal)
        .map((step) => (
          <View
            key={step.threshold}
            pointerEvents="none"
            style={[
              s.notch,
              step.reachedAt === null ? null : s.passed,
              { start: `${markerOf(step, card.target) * 100}%` },
            ]}
          />
        ))}
    </View>
  );
}

/**
 * The community goal on the event's Home (T-306b, FR-250): what everyone reaches together, with a notch for each step, how
 * far they are, and what each step opens. The number counts up while a person looks.
 */
export function CommunityBar({ card, zone }: Readonly<{ card: CommunityCard; zone: string }>) {
  const { t, language } = useI18n();
  const target = formatNumber(card.target, language);
  const said = (progress: number) =>
    t("community.progress", { progress: formatNumber(progress, language), target });
  return (
    <Section title={t("community.title")}>
      <Card>
        <View>
          <AppText variant="label" style={s.title}>
            {textIn(card.title, language)}
          </AppText>
          <AppText muted style={s.words}>
            {t(MEASURE_KEYS[card.measure])}
          </AppText>
        </View>
        <Bar card={card} said={said(card.progress)} />
        <View style={s.line}>
          <CountingNumber
            key={card.goalId}
            value={card.progress}
            format={said}
            variant="label"
            style={s.count}
          />
          <TimeTag card={card} zone={zone} />
        </View>
        <View style={s.steps}>
          {card.steps.map((step) => (
            <Step key={step.threshold} step={step} card={card} />
          ))}
        </View>
        {card.contributed ? (
          <Tag tone="good" icon="checkmark" label={t("community.contributed")} />
        ) : null}
      </Card>
    </Section>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 17, lineHeight: 26 },
  words: { flexShrink: 1, fontSize: 14, lineHeight: 21 },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  count: { flexGrow: 1, fontSize: 16, lineHeight: 24 },
  steps: { gap: 4 },
  step: { flexDirection: "row", gap: 8 },
  notch: { position: "absolute", top: 2, bottom: 2, width: 3, backgroundColor: c.leather },
  passed: { backgroundColor: c.cream },
});
