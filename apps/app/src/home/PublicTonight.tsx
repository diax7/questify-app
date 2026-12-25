import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Section } from "#src/components/Card.tsx";
import { Rows } from "#src/components/Row.tsx";
import { daysText } from "#src/event/when.ts";
import { EventRow } from "#src/home/EventRow.tsx";
import { startFact } from "#src/home/now-facts.ts";
import { phaseOf } from "#src/home/now.ts";
import type { HomeData } from "#src/home/use-home.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";

/** Enough to see that something is on; all of them are on Explore. */
const SHOWN = 3;

/** Where to go tonight, for a player whose own events are over or none: the public events that are on or come next. */
export function PublicTonight({
  home: { tonight, missing, clock },
}: Readonly<{ home: Pick<HomeData, "tonight" | "missing" | "clock"> }>) {
  const { t, language } = useI18n();
  // Where it could not be read, the page says so once for all of its parts.
  if (tonight === null ? missing : tonight.length === 0) return null;
  return (
    <View style={s.tonight}>
      <Section
        title={t("home.publicEvents")}
        action={{ label: t("nav.explore"), onPress: () => router.navigate("/explore") }}
      >
        {tonight === null ? (
          <ListSkeleton rows={2} />
        ) : (
          <Rows>
            {tonight.slice(0, SHOWN).map((event) => {
              const phase = phaseOf({ ...event, status: "active" }, clock);
              const start =
                phase === "soon" ? startFact(event, clock, t, language)?.label : undefined;
              return (
                <EventRow
                  key={event.id}
                  event={event}
                  phase={phase}
                  note={start ?? (phase === "live" ? t("home.live") : daysText(event, language))}
                  onPress={() =>
                    router.push({
                      pathname: "/join/[code]",
                      params: { code: event.joinCode, via: "public_list" },
                    })
                  }
                />
              );
            })}
          </Rows>
        )}
      </Section>
    </View>
  );
}

const s = StyleSheet.create({ tonight: { marginTop: 18 } });
