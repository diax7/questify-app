import Ionicons from "@expo/vector-icons/Ionicons";
import {
  EXPEDITION as c,
  formatNumber,
  joinList,
  type MemberSession,
  type MessageKey,
} from "@questify/shared";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { SESSION_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { CurrencyIcon } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { amountLabel } from "#src/event/amount.ts";
import { noteKeyOf, offerOf, seatsLeftOf, sessionTime, statusKeyOf } from "#src/event/agenda.ts";
import { useTerms } from "#src/event/EventContext.tsx";
import { Fact } from "#src/event/QuestFacts.tsx";
import { useClock } from "#src/event/use-clock.ts";
import { useZone } from "#src/event/use-zone.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Moved } from "#src/places/agenda-memory.ts";
import { minutesOf, type Phase } from "#src/places/day.ts";

type Its = Readonly<{ session: MemberSession }>;

export type CardProps = Its &
  Readonly<{
    phase: Phase;
    moved: Moved | undefined;
    busy: boolean;
    onOpen: (id: string) => void;
    onRegister: (id: string) => void;
  }>;

/** So few seats left that it is worth saying on the card. */
const FEW = 5;

/** What a session gives, as the app writes it everywhere: "+15". */
export function usePoints({ points }: MemberSession): string | null {
  const { language } = useI18n();
  return points === 0 ? null : `\u2066+${formatNumber(points, language)}\u2069`;
}

/**
 * The player's own mark on a session they hold a seat in: themselves. Once the door has let them in it is the check.
 * `short` is for a card, where it stands in the place of the button.
 */
export function YourMark({ session, short = false }: Its & Readonly<{ short?: boolean }>) {
  const { t } = useI18n();
  const { state } = usePlayer();
  const key = statusKeyOf(session);
  if (key === null || key === "agenda.open") return null;
  const me = state.status === "signed_in" ? state.me : undefined;
  const face =
    me === undefined ? null : (
      <Avatar name={me.avatar} username={me.username} size={22} equipment={me.equipment} />
    );
  return key === "agenda.checkedIn" ? (
    <Tag tone="good" icon="checkmark-circle" label={t(key)} />
  ) : (
    <Tag tone="good" lead={face} label={t(short ? "places.registered" : key)} />
  );
}

const MOVED_KEY = {
  time: "places.newTime",
  place: "places.newPlace",
} as const satisfies Record<Moved, MessageKey>;

/** That a session begins at another time, or is somewhere else, than the player last saw. */
export function MovedTag({ moved }: Readonly<{ moved: Moved | undefined }>) {
  const { t } = useI18n();
  return moved === undefined ? null : (
    <Tag tone="hot" icon="alert-circle-outline" label={t(MOVED_KEY[moved])} />
  );
}

export function PointsTag({ session }: Its) {
  const points = usePoints(session);
  return points === null ? null : (
    <Tag tone="hot" lead={<CurrencyIcon size={17} />} label={points} />
  );
}

/** Until when a running session goes on: a time of day, as every other time on the line of hours. */
function Runs({ session: { endsAt } }: Its) {
  const { t, language } = useI18n();
  const time = whenText(endsAt, useClock("minute"), useZone(), language);
  return <Tag icon="hourglass-outline" label={t("town.until", { time })} />;
}

/** Why a session takes nobody: it is full, or its list is closed. That it has begun is seen on the line. */
function shutKeyOf(session: MemberSession) {
  const key = noteKeyOf(session);
  return key === "agenda.started" ? null : key;
}

export function Shut({ session }: Its) {
  const { t } = useI18n();
  const key = shutKeyOf(session);
  return key === null ? null : <Tag label={t(key)} />;
}

/** How the player stands with a session that has no button, in the button's place: a seat, no need of one, or none left. */
function Stands({ session }: Its) {
  const { t } = useI18n();
  const key = statusKeyOf(session);
  if (key === "agenda.open") return <Fact icon="people-outline" words={t("places.forAll")} />;
  return key === null ? <Shut session={session} /> : <YourMark session={session} short />;
}

/** What a screen reader says of a session: when, what, where, what it gives, and how the player stands with it. */
function useSaid(session: MemberSession, moved?: Moved): string {
  const { t, language } = useI18n();
  const terms = useTerms();
  const points = usePoints(session);
  const status = statusKeyOf(session) ?? noteKeyOf(session);
  const said = [
    sessionTime(session, useZone(), language).hours,
    t(`agenda.kind.${session.kind}`),
    textIn(session.title, language),
    textIn(session.place, language),
    points === null ? "" : amountLabel(t, terms, language, points),
    moved === undefined ? "" : t(MOVED_KEY[moved]),
    status === null ? "" : t(status),
  ];
  return joinList(
    said.filter((words) => words !== ""),
    language,
  );
}

/** Where it is, how long it takes and what it gives. */
function Facts({ session }: Its) {
  const { t, language } = useI18n();
  const points = usePoints(session);
  const place = textIn(session.place, language);
  const minutes = formatNumber(minutesOf(session), language);
  return (
    <View aria-hidden style={s.facts}>
      {place === "" ? null : <Fact icon="location-outline" words={place} whole />}
      <Fact icon="time-outline" words={t("town.minutes", { minutes })} />
      {points === null ? null : (
        <View style={s.gives}>
          <CurrencyIcon size={18} />
          <AppText variant="label" style={s.points}>
            {points}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** The last seats, and at the end of the row the button that takes one (PE-25). */
function Take({
  session,
  busy,
  onRegister,
}: Its & Pick<CardProps, "busy" | "onRegister">): ReactNode {
  const { t, language } = useI18n();
  const left = seatsLeftOf(session);
  const title = textIn(session.title, language);
  return (
    <View style={s.take}>
      {left === null || left > FEW ? null : (
        <Tag tone="hot" label={t("agenda.seatsLeft", { count: formatNumber(left, language) })} />
      )}
      <View style={s.button}>
        <Button
          label={t("places.register")}
          accessibilityLabel={`${t("places.register")}: ${title}`}
          busy={busy}
          onPress={() => onRegister(session.id)}
        />
      </View>
    </View>
  );
}

/** A session that runs or is still to come. The one that runs stands in the light. */
export function SessionCard({ session, phase, moved, busy, onOpen, onRegister }: CardProps) {
  const { language } = useI18n();
  const said = useSaid(session, moved);
  const takes = offerOf(session) === "register";
  const news = phase === "now" || moved !== undefined;
  const stands = statusKeyOf(session) !== null || shutKeyOf(session) !== null;
  return (
    <Card tone={phase === "now" ? "glow" : "ivory"} style={s.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={said}
        onPress={() => onOpen(session.id)}
        style={({ pressed }) => [s.whole, takes && s.above, pressed && s.pressed]}
      >
        <View style={s.head}>
          <Art name={SESSION_ART[session.kind]} size={44} />
          <View style={s.words}>
            <AppText variant="label" style={s.title}>
              {textIn(session.title, language)}
            </AppText>
            <Facts session={session} />
          </View>
        </View>
        {news || stands ? (
          <View aria-hidden style={s.foot}>
            <View style={s.tags}>
              {phase === "now" ? <Runs session={session} /> : null}
              <MovedTag moved={moved} />
            </View>
            <Stands session={session} />
          </View>
        ) : null}
      </Pressable>
      {takes ? <Take session={session} busy={busy} onRegister={onRegister} /> : null}
    </Card>
  );
}

/** A session that is over: only its name, and the check of a player who was there. */
export function SessionLine({ session, onOpen }: Its & Pick<CardProps, "onOpen">) {
  const { language } = useI18n();
  const said = useSaid(session);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={said}
      onPress={() => onOpen(session.id)}
      style={({ pressed }) => [s.line, pressed && s.pressed]}
    >
      <AppText muted numberOfLines={2} style={s.over}>
        {textIn(session.title, language)}
      </AppText>
      {session.checkedIn ? (
        <Ionicons name="checkmark-circle" size={20} color={c.pine} aria-hidden />
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { padding: 0, gap: 0 },
  whole: { gap: 10, padding: 13 },
  above: { paddingBottom: 9 },
  gives: { flexDirection: "row", alignItems: "center", gap: 4 },
  points: { fontSize: 14, lineHeight: 21, color: c.brassInk },
  pressed: { opacity: 0.72 },
  head: { flexDirection: "row", gap: 11 },
  words: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontSize: 16, lineHeight: 24 },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2 },
  foot: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  tags: { flexGrow: 1, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  take: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: 13,
    paddingBottom: 12,
  },
  button: { marginStart: "auto" },
  line: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  over: { flex: 1, fontSize: 15, lineHeight: 23, color: c.shade },
});
