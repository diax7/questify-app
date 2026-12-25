import {
  EXPEDITION as c,
  formatNumber,
  toLocalInput,
  zoneLabel,
  type MemberSession,
} from "@questify/shared";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { Choices } from "#src/components/Choices.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { PageBody, useBottomEdge, useBring } from "#src/components/PageBody.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { shownSessions } from "#src/event/agenda.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventPage } from "#src/event/EventScreen.tsx";
import { venuePlaces } from "#src/event/maps.ts";
import { PAGE } from "#src/event/stage.ts";
import { useClock } from "#src/event/use-clock.ts";
import { useVenueMaps } from "#src/event/use-venue-maps.ts";
import { useZone } from "#src/event/use-zone.ts";
import { deviceZone } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { LampRow, StopRow } from "#src/places/AgendaLine.tsx";
import type { Moved } from "#src/places/agenda-memory.ts";
import {
  dayName,
  dayOf,
  dayTitle,
  dayToShow,
  daysOf,
  lineOf,
  type Day,
  type Stop,
} from "#src/places/day.ts";
import { SessionSheet } from "#src/places/SessionSheet.tsx";
import {
  useAgenda,
  useMoved,
  useSeat,
  type Seat,
  useNamed,
  type Named,
} from "#src/places/use-agenda.ts";

/** Whether only the player's own sessions are shown: their own face, and how many there are. */
function MineChip({
  count,
  on,
  onPress,
}: Readonly<{ count: number; on: boolean; onPress: () => void }>) {
  const { t, language } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  // On the narrowest phones the page's name needs the room.
  const small = useWindowDimensions().width < 360;
  const words = t("agenda.mine");
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={onPress}
      style={({ pressed }) => [s.chip, small && s.bare, on && s.on, pressed && s.pressed]}
    >
      {me === undefined || small ? null : (
        <Avatar name={me.avatar} username={me.username} size={28} equipment={me.equipment} />
      )}
      <AppText variant="label" maxFontSizeMultiplier={1.3} style={[s.word, on && s.onWord]}>
        {count === 0 || small ? words : `${words} · ${formatNumber(count, language)}`}
      </AppText>
    </Pressable>
  );
}

/**
 * Brings the moment to the top of the page once, on the first look: after that the page stays where the player left it. A
 * session that was named comes into view each time it is.
 */
function Moment({
  first,
  named,
  children,
}: Readonly<{ first: boolean; named: Named | null; children: ReactNode }>) {
  const part = useRef<View>(null);
  const bring = useBring();
  const [comes] = useState(first);
  useEffect(() => {
    if (!comes) return undefined;
    const frame = requestAnimationFrame(() => bring(part.current));
    return () => cancelAnimationFrame(frame);
  }, [comes, bring]);
  useEffect(() => {
    if (named === null) return undefined;
    const frame = requestAnimationFrame(() => bring(part.current, "whole"));
    return () => cancelAnimationFrame(frame);
  }, [named, bring]);
  return (
    <View ref={part} collapsable={false}>
      {children}
    </View>
  );
}

/** The day in full, and the zone of its hours for a phone that lives in another one. */
function DayHead({ day, zone, now }: Readonly<{ day: string; zone: string; now: number }>) {
  const { language } = useI18n();
  const at = new Date(now);
  const away = toLocalInput(at, zone) !== toLocalInput(at, deviceZone());
  return (
    <View style={s.day}>
      <AppText variant="title" accessibilityRole="header" style={s.date}>
        {dayTitle(day, language)}
      </AppText>
      {away ? (
        <AppText muted style={s.zone}>
          {zoneLabel(zone, language)}
        </AppText>
      ) : null}
    </View>
  );
}

type LineProps = Readonly<{
  day: Day;
  today: string;
  now: number;
  zone: string;
  /** The page has not brought this moment into view yet. */
  fresh: boolean;
  named: Named | null;
  /** The lamp has caught light on this page. */
  seen: RefObject<boolean>;
  row: (stop: Stop, first: boolean) => ReactNode;
}>;

/** One day: its sessions along the line of hours, with the lamp post where the evening has got to. */
function Line({ day, today, now, zone, fresh, named, seen, row }: LineProps) {
  const { t } = useI18n();
  const isToday = day.day === today;
  const stops = lineOf(day, { now, zone, today: isToday });
  const over = isToday && stops.every(({ phase }) => phase === "past");
  // With one session or none above it, the moment is on the screen by itself.
  const at = stops.findIndex(({ phase, lamp }) => phase === "now" || lamp);
  const time = toLocalInput(new Date(now), zone).slice(11);
  return (
    <View>
      {stops.map((stop, index) => (
        <Enter key={stop.session.id} index={Math.max(0, index - Math.max(0, at))}>
          <Moment
            first={fresh && index === at && at > 1}
            named={named?.id === stop.session.id ? named : null}
          >
            {stop.lamp ? <LampRow lit words={t("places.now", { time })} seen={seen} /> : null}
            {row(stop, index === 0 && !stop.lamp)}
          </Moment>
        </Enter>
      ))}
      {over ? <LampRow lit={false} words={t("places.over")} seen={seen} /> : null}
    </View>
  );
}

/** Nothing to show: no agenda yet, or no session of the player's own. */
function Nothing({ mine, onAll }: Readonly<{ mine: boolean; onAll: () => void }>) {
  const { t } = useI18n();
  return (
    <StateView
      art="calendar"
      title={t(mine ? "agenda.emptyMine" : "agenda.empty")}
      action={mine ? { label: t("agenda.all"), onPress: onAll } : undefined}
    />
  );
}

/** The pins of the places that sessions name. */
function usePlaces(eventId: string) {
  const { featureOn } = useEvent();
  const { language } = useI18n();
  const maps = useVenueMaps(eventId, featureOn("maps"));
  const places = useMemo(() => venuePlaces(maps, language), [maps, language]);
  return (session: MemberSession) =>
    places.get(textIn(session.place, language).trim().toLowerCase());
}

/** The address names a session no longer: it has been shown. */
const clearLink = () => router.setParams({ session: undefined });

/** The one session that is open: it stays drawn while its sheet falls. */
function useOpened(named: Named | null) {
  const [opened, setOpened] = useState<Readonly<{ id: string; open: boolean }> | null>(null);
  useEffect(() => {
    if (named !== null) setOpened({ id: named.id, open: true });
  }, [named]);
  return {
    opened,
    open: (id: string) => setOpened({ id, open: true }),
    close: () => setOpened((last) => (last === null ? null : { ...last, open: false })),
  };
}

type Shown = Readonly<{
  eventId: string;
  sessions: readonly MemberSession[];
  mine: boolean;
  onAll: () => void;
  asked: string | undefined;
  reload: () => void;
  pull: Pull;
}>;

/** The day of this session. */
const dayWith = (days: readonly Day[], session: string | undefined): string | undefined =>
  days.find(({ sessions }) => sessions.some(({ id }) => id === session))?.day;

/** The day that is looked at: the chosen one, the one of a session that was named, or the one that matters now. */
function useDay(days: readonly Day[], now: number, asked: string | undefined, named: Named | null) {
  const [chosen, setChosen] = useState<string>();
  const [start] = useState(() => dayWith(days, asked));
  const [first] = useState(() => start ?? dayToShow(days, now));
  useEffect(() => {
    const day = dayWith(days, named?.id);
    if (day !== undefined) setChosen(day);
  }, [named]);
  const wanted = chosen ?? first;
  const day =
    days.find((one) => one.day === wanted) ?? days.find((one) => one.day === dayToShow(days, now));
  return { day, setChosen, fresh: chosen === undefined && start === undefined };
}

/** The sheet of the session that is open. It opens by itself for a question or a refusal after a card was pressed. */
function Opened({
  eventId,
  named,
  seat,
  moved,
  children,
}: Readonly<{
  eventId: string;
  named: Named | null;
  seat: Seat;
  moved: Readonly<Record<string, Moved>>;
  children: (open: (id: string) => void) => ReactNode;
}>) {
  const { opened, open, close } = useOpened(named);
  const placeOf = usePlaces(eventId);
  const held = seat.sessions.find(({ id }) => id === opened?.id);
  const stuck = seat.question?.id ?? seat.problem?.id;
  useEffect(() => (stuck === undefined ? undefined : open(stuck)), [stuck]);
  return (
    <>
      {children(open)}
      {held === undefined ? null : (
        <SessionSheet
          eventId={eventId}
          session={held}
          moved={moved[held.id]}
          place={placeOf(held)}
          visible={opened?.open === true}
          seat={seat}
          onClose={() => {
            close();
            seat.leave();
          }}
        />
      )}
    </>
  );
}

function Agenda({ eventId, sessions: read, mine, onAll, asked, reload, pull }: Shown) {
  const { t, language } = useI18n();
  const zone = useZone();
  const now = useClock();
  const edge = useBottomEdge();
  const seat = useSeat(eventId, read, reload);
  const { sessions } = seat;
  const days = useMemo(() => daysOf(shownSessions(sessions, mine), zone), [sessions, mine, zone]);
  const named = useNamed(asked, read, clearLink);
  const { day, setChosen, fresh } = useDay(days, now, asked, named);
  const moved = useMoved(eventId, read);
  const seen = useRef(false);
  const today = dayOf(now, zone);
  return (
    <Opened eventId={eventId} named={named} seat={seat} moved={moved}>
      {(open) => (
        <>
          <Choices
            label={t("places.days")}
            choices={days.map((one) => ({
              id: one.day,
              label: one.day === today ? t("places.today") : dayName(one.day, language),
            }))}
            chosen={day?.day ?? ""}
            onChoose={setChosen}
          />
          <PageBody scroll pull={pull} sides={PAGE} edge={edge}>
            {day === undefined ? (
              <Nothing mine={mine} onAll={onAll} />
            ) : (
              <View key={`${day.day} ${mine}`}>
                <DayHead day={day.day} zone={zone} now={now} />
                <Line
                  day={day}
                  today={today}
                  now={now}
                  zone={zone}
                  fresh={fresh}
                  named={named}
                  seen={seen}
                  row={(stop, first) => (
                    <StopRow
                      stop={stop}
                      first={first}
                      named={named?.id === stop.session.id}
                      moved={moved[stop.session.id]}
                      busy={seat.busy === stop.session.id}
                      onOpen={open}
                      onRegister={seat.register}
                    />
                  )}
                />
              </View>
            )}
          </PageBody>
        </>
      )}
    </Opened>
  );
}

/** The line of hours while the sessions are on their way. */
const Outline = () => (
  <Loading>
    <View style={s.outline}>
      <Bone width={170} height={28} />
      {[104, 104, 104, 104].map((height, index) => (
        <View key={index} style={s.bones}>
          <Bone width={40} height={18} />
          <View style={s.wide}>
            <Bone width="100%" height={height} radius={20} />
          </View>
        </View>
      ))}
    </View>
  </Loading>
);

/** The agenda: the event's hours as one line, with a lamp where it has got to. */
export function AgendaPage({ asked }: Readonly<{ asked: string | undefined }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const read = useAgenda(eventId);
  const [mine, setMine] = useState(false);
  const sessions = read.data ?? [];
  const own = shownSessions(sessions, true).length;
  // Without a session that takes names there is nothing of one's own to look for.
  const takes = sessions.some(({ access }) => access === "registration");
  return (
    <EventPage
      title={t("agenda.title")}
      footer={null}
      action={
        takes ? <MineChip count={own} on={mine} onPress={() => setMine((on) => !on)} /> : undefined
      }
    >
      <Loaded read={read} outline={<Outline />}>
        {(all) => (
          <Agenda
            eventId={eventId}
            sessions={all}
            mine={mine}
            onAll={() => setMine(false)}
            asked={asked}
            reload={read.retry}
            pull={read}
          />
        )}
      </Loaded>
    </EventPage>
  );
}

const s = StyleSheet.create({
  chip: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingStart: 8,
    paddingEnd: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.edge,
    backgroundColor: c.ivory,
  },
  bare: { paddingStart: 12, paddingEnd: 12 },
  on: { backgroundColor: c.pine, borderColor: c.pine },
  pressed: { transform: [{ scale: 0.97 }] },
  word: { fontSize: 14, lineHeight: 21 },
  onWord: { color: c.cream },
  day: { minHeight: 44, justifyContent: "center", marginBottom: 8 },
  date: { fontSize: 20, lineHeight: 30 },
  zone: { fontSize: 13, lineHeight: 20 },
  outline: { gap: 18, paddingTop: 12 },
  bones: { flexDirection: "row", gap: 34 },
  wide: { flex: 1 },
});
