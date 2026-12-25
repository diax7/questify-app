import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Section } from "#src/components/Card.tsx";
import { Rows } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { daysText } from "#src/event/when.ts";
import { EventRow } from "#src/home/EventRow.tsx";
import { groupEvents, PAST_SHOWN } from "#src/home/home-groups.ts";
import type { HomeEvent } from "#src/home/home-reads.ts";
import { startFact } from "#src/home/now-facts.ts";
import type { Phase } from "#src/home/now.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** What stands under the name and the days: that the player is not in yet, or only tries it out. */
function Standing({ event }: Readonly<{ event: HomeEvent }>) {
  const { t } = useI18n();
  const { status, rehearsal } = event;
  const waits = status === "pending" || status === "declined";
  if (!waits && !rehearsal) return null;
  return (
    <View style={s.standing}>
      <Tag
        tone={status === "declined" ? "calm" : "hot"}
        label={t(waits ? `players.status.${status}` : "rehearsal.badge")}
      />
    </View>
  );
}

function Line({
  event,
  phase,
  clock,
}: Readonly<{ event: HomeEvent; phase: Phase; clock: number }>) {
  const { t, language } = useI18n();
  const { startsAt = null, endsAt = null, timezone = "Asia/Riyadh" } = event;
  const start = phase === "soon" ? startFact(event, clock, t, language)?.label : undefined;
  return (
    <EventRow
      event={event}
      phase={phase}
      note={start ?? daysText({ startsAt, endsAt, timezone }, language)}
      facts={<Standing event={event} />}
      onPress={() => router.replace(`/event/${event.id}`)}
    />
  );
}

/**
 * The player's other events (FR-122, FR-832), as gates further off: live now, coming up, past. The one at the open gate is
 * not among them. Requests that wait or were declined say so. Older past events are in the event history.
 */
export function MyEvents({
  events,
  clock,
}: Readonly<{ events: readonly HomeEvent[]; clock: number }>) {
  const { t } = useI18n();
  const { live, upcoming, past } = groupEvents(events, clock);
  const history = { label: t("journal.see"), onPress: () => router.push("/event-history") };
  const groups = [
    { title: t("home.live"), events: live, phase: "live", action: undefined },
    { title: t("home.upcoming"), events: upcoming, phase: "soon", action: undefined },
    {
      title: t("home.past"),
      events: past.slice(0, PAST_SHOWN),
      phase: "over",
      action: past.length > PAST_SHOWN ? history : undefined,
    },
  ] as const;
  return (
    <View style={s.groups}>
      {groups
        .filter((group) => group.events.length > 0)
        .map((group) => (
          <Section key={group.phase} title={group.title} action={group.action}>
            <Rows>
              {group.events.map((event) => (
                <Line key={event.id} event={event} phase={group.phase} clock={clock} />
              ))}
            </Rows>
          </Section>
        ))}
    </View>
  );
}

const s = StyleSheet.create({
  // As far from one another as the parts of the page are (`HomeBlock`).
  groups: { gap: 18 },
  standing: { paddingTop: 5, paddingBottom: 3 },
});
