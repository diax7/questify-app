import { Tag } from "#src/components/Tag.tsx";
import { useLive } from "#src/event/LiveContext.tsx";
import { lastHour, secondsCount } from "#src/event/running-now.ts";
import { useClock } from "#src/event/use-clock.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** The server's time for something that ends: by the second once it ends within the hour. */
export function useClockFor(endsAt: string | null): number {
  const { clockOffsetMs } = useLive();
  const near = endsAt !== null && secondsCount(endsAt, Date.now() + clockOffsetMs);
  return useClock(near ? "second" : "minute");
}

/** When something ends: counted down in its last hour, before that the time it ends. */
export function EndsTag({
  endsAt,
  now,
  zone,
}: Readonly<{ endsAt: string; now: number; zone: string }>) {
  const { t, language } = useI18n();
  const left = lastHour(endsAt, now);
  const time = whenText(endsAt, now, zone, language);
  return (
    <Tag
      tone={left === null ? "calm" : "hot"}
      icon="hourglass-outline"
      label={left ?? t("town.until", { time })}
    />
  );
}
