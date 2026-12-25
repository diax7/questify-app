"use client";

import {
  formatNumber,
  termFor,
  type ActivityAnalytics,
  type Economy,
  type Language,
  type Participation,
} from "@questify/shared";
import styles from "#src/components/analytics/analytics.module.css";
import { ListCard } from "#src/components/analytics/ListCard.tsx";
import { useShareText } from "#src/components/analytics/use-count-words.ts";
import { NumberStrip } from "#src/components/run/NumberStrip.tsx";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import { daysWith, questsOf } from "#src/lib/activity.ts";
import { cameBy, percentOf, sourceRows } from "#src/lib/analytics.ts";
import { textFor } from "#src/lib/quests.ts";
import { takenOf } from "#src/lib/reward-shelf.ts";
import { BarRows, PanelGrid, type BarRow } from "#src/ui/Charts.tsx";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Section, Stack } from "#src/ui/Section.tsx";

type Of<Data> = Readonly<{ language: Language; data: Data }>;

/** How many rows a card of the whole width shows: three and three. */
const WIDE_ROWS = 6;

/** Bars in two columns where the page has the room for them. */
function WideBars({ rows }: Readonly<{ rows: readonly BarRow[] }>) {
  const half = Math.ceil(rows.length / 2);
  return rows.length < 2 ? (
    <BarRows rows={rows} />
  ) : (
    <div className={styles.bars}>
      <BarRows rows={rows.slice(0, half)} />
      <BarRows rows={rows.slice(half)} />
    </div>
  );
}

/** One bar for every part of a whole, each with its number and its share. */
function useParts(language: Language) {
  const shareText = useShareText(language);
  return (
    parts: readonly Readonly<{ key: string; label: string; count: number }>[],
    all: number,
  ): readonly BarRow[] =>
    parts.map(({ key, label, count }) => ({
      key,
      label,
      value: shareText(count, percentOf(count, all)),
      share: all === 0 ? 0 : count / all,
    }));
}

/** How people came in (FR-1202), the way that brought most first. The ways nobody used stand with the rest of them. */
function Sources({ language, data: { joined, sources } }: Of<Participation>) {
  const t = useTranslator(language);
  const partsOf = useParts(language);
  const rowsOf = (rows: ReturnType<typeof sourceRows>) =>
    partsOf(
      rows.map(({ key, count }) => ({ key, label: t(`analytics.source.${key}`), count })),
      joined,
    );
  const every = sourceRows(sources);
  const rows = rowsOf(cameBy(sources));
  const [only] = rows;
  return (
    <ListCard
      language={language}
      title={t("analytics.sources")}
      all={rows.length < every.length ? <BarRows rows={rowsOf(every)} /> : null}
    >
      {rows.length === 1 && only !== undefined ? (
        // The whole of it needs no bar to compare it with.
        <p className={styles.only}>
          <bdi>{only.label}</bdi> · <bdi>{only.value}</bdi>
        </p>
      ) : (
        <BarRows rows={rows} />
      )}
    </ListCard>
  );
}

/** Who came back on another day (FR-1201), of everybody who took part. */
function DaysPlayed({ language, data: { active, returning } }: Of<Participation>) {
  const t = useTranslator(language);
  const partsOf = useParts(language);
  return (
    <Section level={3} title={t("office.daysPlayed")}>
      <BarRows
        rows={partsOf(
          [
            { key: "one", label: t("office.oneDay"), count: active - returning },
            { key: "more", label: t("office.moreDays"), count: returning },
          ],
          active,
        )}
      />
    </Section>
  );
}

/** Participation (FR-1201, FR-1202): how people came in, and once there were two days to play on, who came back. */
export function ParticipationFigures({
  activity,
  ...of
}: Of<Participation> & Readonly<{ activity: ActivityAnalytics }>) {
  return (
    <PanelGrid>
      <Sources {...of} />
      {daysWith(questsOf(activity)) < 2 ? null : <DaysPlayed {...of} />}
    </PanelGrid>
  );
}

/** Each reward (FR-1205) in the shop's own words: collected, still waiting at the desk, and what is left. */
function useRewardRows(language: Language, rewards: Economy["rewards"]): readonly BarRow[] {
  const t = useTranslator(language);
  const count = (value: number) => ({ count: formatNumber(value, language) });
  const taken = rewards
    .map((reward) => ({ ...reward, ...takenOf(reward) }))
    .toSorted((first, second) => second.collected - first.collected);
  const most = Math.max(1, ...taken.map(({ collected }) => collected));
  return taken.map(({ id, name, removed, collected, reserved, stockLeft }) => ({
    key: id,
    label: <bdi>{textFor(name, language)}</bdi>,
    flag: removed ? <Badge tone="info">{t("analytics.rewards.removed")}</Badge> : undefined,
    value: t("office.collectedCount", count(collected)),
    share: collected / most,
    meta: [
      ...(reserved === 0 ? [] : [t("office.reservedCount", count(reserved))]),
      t("office.leftCount", count(stockLeft)),
    ].join(" · "),
  }));
}

/** Rewards and points (FR-1205): what was earned and spent, and what people took home. */
export function RewardFigures({ language, data }: Of<Economy>) {
  const t = useTranslator(language);
  const currency = termFor(useEventTerms().currency, language);
  const rows = useRewardRows(language, data.rewards);
  return (
    <Stack>
      <NumberStrip
        label={currency}
        numbers={[
          {
            label: t("analytics.earned", { currency }),
            value: formatNumber(data.earned, language),
            info: infoTip(t, "analytics.earnedHint"),
          },
          {
            label: t("analytics.spent", { currency }),
            value: formatNumber(data.spent, language),
            info: infoTip(t, "analytics.spentHint"),
          },
        ]}
      />
      <ListCard
        language={language}
        title={t("analytics.rewards")}
        all={rows.length > WIDE_ROWS ? <BarRows rows={rows} /> : null}
      >
        {rows.length === 0 ? (
          <Muted>{t("studio.empty.rewards")}</Muted>
        ) : (
          <WideBars rows={rows.slice(0, WIDE_ROWS)} />
        )}
      </ListCard>
    </Stack>
  );
}
