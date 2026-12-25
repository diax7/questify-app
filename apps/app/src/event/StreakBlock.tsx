import { formatNumber, type EventStreak } from "@questify/shared";
import { IDEA_ART } from "#src/art/meaning.ts";
import { Row, Rows } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { streakLines } from "#src/streaks/lines.ts";

/**
 * The player's days in a row in this event (T-405b, FR-417), and what the next quest today adds to them. Nothing counts
 * down and nothing warns of a loss (ADR-300).
 */
export function StreakBlock({ streak }: Readonly<{ streak: EventStreak }>) {
  const { t, language } = useI18n();
  const { headline, detail } = streakLines(streak, t, language);
  // The bonus is for the first quest of a day, from the second day on.
  const waits = !streak.playedToday && !streak.closedToday && streak.days > 0;
  const points = waits ? streak.bonusPoints : null;
  return (
    <Rows>
      <Row
        art={IDEA_ART.streak}
        title={headline ?? detail}
        note={headline === null ? undefined : detail}
        end={
          points === null ? undefined : (
            <Tag tone="hot" label={`\u2066+${formatNumber(points, language)}\u2069`} />
          )
        }
      />
    </Rows>
  );
}
