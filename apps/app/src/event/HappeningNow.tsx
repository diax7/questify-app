import { joinList, type HomeKey, type MemberSession, type MessageKey } from "@questify/shared";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { IDEA_ART, questArt, SESSION_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { CheersBar } from "#src/event/CheersBar.tsx";
import { cheersUntil } from "#src/event/cheers.ts";
import { Coming, Steady, useLast } from "#src/event/Coming.tsx";
import { EndsTag } from "#src/event/EndsTag.tsx";
import { useLive } from "#src/event/LiveContext.tsx";
import { useQuestList } from "#src/event/quest-list.ts";
import { runningNow, secondsCount, type Running } from "#src/event/running-now.ts";
import { useClock } from "#src/event/use-clock.ts";
import { openWay } from "#src/event/ways.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

/** What runs now, by the second only while something on it is in its last hour. */
function useRunning(
  eventId: string,
  sessions: readonly MemberSession[],
  except: string | undefined,
): Readonly<{ rows: readonly Running[]; now: number }> {
  const live = useLive();
  const quests = useQuestList(eventId);
  const [bySecond, setBySecond] = useState(false);
  const now = useClock(bySecond ? "second" : "minute");
  const rows = runningNow({ live, quests, sessions }, now, except);
  const counts = live.cheers !== null || rows.some((row) => secondsCount(row.endsAt, now));
  useEffect(() => setBySecond(counts), [counts]);
  return { rows, now };
}

const pictureOf = (row: Running): ArtName => {
  if (row.kind === "boost") return IDEA_ART.doublePoints;
  if (row.kind === "session") return SESSION_ART[row.about];
  return questArt(row.kind === "poll" ? "vote" : row.type).icon;
};

const KINDS: Readonly<Record<Exclude<Running["kind"], "session">, MessageKey>> = {
  poll: "poll.live",
  flash: "quests.flash.badge",
  boost: "live.boost.title",
};

function open(row: Running, eventId: string): void {
  if (row.kind === "session") openWay("agenda", eventId);
  else openWay("quest", eventId, row.kind === "boost" ? undefined : row.id);
}

/** One thing that runs: what it is, what kind of thing, and how long it still runs. */
function RunningRow({
  row,
  now,
  zone,
  eventId,
}: Readonly<{ row: Running; now: number; zone: string; eventId: string }>) {
  const { t, language } = useI18n();
  const name = row.title === null ? "" : textIn(row.title, language);
  // A session says where it is; the others what kind of thing they are.
  const kind = row.kind === "session" ? textIn(row.place, language) : t(KINDS[row.kind]);
  const title = name === "" ? kind : name;
  const until = t("town.until", { time: whenText(row.endsAt, now, zone, language) });
  return (
    <Row
      art={pictureOf(row)}
      title={title}
      // The seconds would be read out over and over; the time it ends says the same once.
      label={joinList(
        [title, kind === title ? "" : kind, until].filter((part) => part !== ""),
        language,
      )}
      facts={
        <View style={s.facts}>
          {kind === title || kind === "" ? null : (
            <AppText muted style={s.kind}>
              {kind}
            </AppText>
          )}
          <EndsTag endsAt={row.endsAt} now={now} zone={zone} />
        </View>
      }
      onPress={() => open(row, eventId)}
    />
  );
}

/** The space between two parts of a section. */
const BETWEEN = 10;

/**
 * What runs in the event at this moment (FR-806): cheers for the big screen, live polls, flash quests, double points and the
 * sessions that have begun, each with the time it still has. It opens when the first begins and closes with the last.
 */
export function HappeningNow({
  eventId,
  zone,
  sessions,
  blocks,
  except,
}: Readonly<{
  eventId: string;
  zone: string;
  sessions: readonly MemberSession[];
  /** What the organizer shows on Home. */
  blocks: readonly HomeKey[];
  /** The quest the page already puts forward; it says there how long it runs. */
  except: string | undefined;
}>) {
  const { t } = useI18n();
  const { cheers } = useLive();
  const { rows, now } = useRunning(eventId, sessions, except);
  const cheering = cheersUntil(blocks, cheers, now);
  const there = cheering !== null || rows.length > 0;
  const shown = useLast(rows, there);
  const cheered = useLast(cheering, cheering !== null);
  return (
    <Coming open={there}>
      <Section title={t("happening.title")}>
        {/* It closes with the whole section when nothing else runs. */}
        <Coming open={cheering !== null || !there} gap={BETWEEN}>
          {cheered === null ? null : <CheersBar eventId={eventId} endsAt={cheered} now={now} />}
        </Coming>
        {shown.length === 0 ? null : (
          <Steady>
            <Rows>
              {shown.map((row) => (
                <RunningRow
                  key={`${row.kind}:${row.id}`}
                  row={row}
                  now={now}
                  zone={zone}
                  eventId={eventId}
                />
              ))}
            </Rows>
          </Steady>
        )}
      </Section>
    </Coming>
  );
}

const s = StyleSheet.create({
  facts: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 3 },
  kind: { flexShrink: 1, fontSize: 14, lineHeight: 21 },
});
