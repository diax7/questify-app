"use client";

import { formatNumber, type StreakSettings } from "@questify/shared";
import { FeaturePlace } from "#src/components/event/FeaturePlace.tsx";
import { OnOff, isLive, useBoard } from "#src/components/event/FeatureRows.tsx";
import { useOnOff } from "#src/components/event/use-on-off.ts";
import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { settingsOf, switched } from "#src/lib/streak.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { nameInfo } from "#src/ui/name-info.ts";

/** The event's streak as it is saved (FR-417, FR-1615). */
export function useStreak(info: EventInfo) {
  const api = eventApi(info);
  return useEventRead(`${api}/streak`, settingsOf, api);
}

/** The streak's switch, and the way to its settings, which says what the bonus is while it is paid. */
function Running({
  info,
  settings,
  href,
}: Readonly<{ info: EventInfo; settings: StreakSettings; href: string }>) {
  const { language } = info;
  const t = useTranslator(language);
  const title = t("events.streak.title");
  const { on, busy, flip } = useOnOff(useBoard(info), {
    path: "/streak",
    now: settings.enabled,
    payload: (enabled) => switched(settings, enabled),
    question: isLive(info)
      ? {
          title: t("events.switchOff.title", { feature: title }),
          body: t("events.switchOff.body"),
          confirmLabel: t("events.switchOff.confirm"),
        }
      : null,
  });
  const { bonusPoints: bonus } = settings;
  return (
    <ListRow
      tight
      language={language}
      icon="sun"
      title={title}
      facts={[
        <FeaturePlace key="settings" href={href}>
          {on && bonus !== null
            ? t("studio.streak.bonus", { points: formatNumber(bonus, language) })
            : t("studio.place.bonus")}
        </FeaturePlace>,
      ]}
      action={
        <OnOff
          language={language}
          label={t("events.streak.label")}
          owner={info.owner}
          on={on}
          busy={busy}
          flip={flip}
        />
      }
    />
  );
}

/** The event's day streak as a row among its features. An event of one day has none, and its info button says why. */
export function StreakRow({
  info,
  state,
  reload,
  href,
}: Readonly<{ info: EventInfo; href: string }> & ReturnType<typeof useStreak>) {
  const { language } = info;
  const t = useTranslator(language);
  const title = t("events.streak.title");
  if (state.kind !== "ready") {
    return (
      <ListRow
        language={language}
        icon="sun"
        title={title}
        facts={[t("state.failed")]}
        action={
          <Button size="sm" onClick={() => void reload()}>
            {t("common.retry")}
          </Button>
        }
      />
    );
  }
  return state.value.multiDay ? (
    <Running info={info} settings={state.value} href={href} />
  ) : (
    <ListRow
      tight
      language={language}
      icon="sun"
      title={title}
      state={nameInfo(infoTip(t, "events.streak.singleDay"), title)}
      action={<Badge>{t("studio.state.off")}</Badge>}
    />
  );
}
