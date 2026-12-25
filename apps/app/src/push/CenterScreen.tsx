import { EXPEDITION as c, type NotificationItem } from "@questify/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { noticeArt } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { isolatedName, nameRuns } from "#src/event/full-name.ts";
import { useClock } from "#src/event/use-clock.ts";
import { deviceZone } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { byDay, cameAt, joinRouteOf, rowRoute, wordsOf, type Day } from "#src/push/center.ts";
import { useUnread } from "#src/push/unread-store.ts";
import { useCenter, type Center } from "#src/push/use-center.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";

const DAY_TITLE = {
  today: "me.today",
  yesterday: "me.yesterday",
  earlier: "me.earlier",
} as const satisfies Record<Day, string>;

/** Where a tap leads: the screen the message is about, the join page of an invitation, or nowhere. */
function leadsTo(item: NotificationItem) {
  const join = joinRouteOf(item);
  if (join !== null) return join;
  const route = rowRoute(item);
  return route.kind === "route" ? route.href : null;
}

/**
 * The small line under a message: its event and when it came. Beside a time alone a long name gets shorter; with a day in
 * it, further back, the line may take two.
 */
function Under({ from, came, day }: Readonly<{ from: string | null; came: string; day: Day }>) {
  if (from === null || came === "" || day === "earlier") {
    const words = [from === null ? "" : isolatedName(from), came].filter((part) => part !== "");
    return words.length === 0 ? null : (
      <AppText muted style={s.small}>
        {words.join(" · ")}
      </AppText>
    );
  }
  return (
    <View style={s.under}>
      <AppText
        muted
        numberOfLines={1}
        style={[s.small, s.from, { writingDirection: nameRuns(from) }]}
      >
        {from}
      </AppText>
      <AppText muted style={[s.small, s.came]}>{`· ${came}`}</AppText>
    </View>
  );
}

/** What stands under what happened: the rest of the words, and the small line. */
function Facts({
  more,
  short,
  ...under
}: ComponentProps<typeof Under> & Readonly<{ more: string | null; short: boolean }>) {
  return (
    <>
      {more === null ? null : (
        <AppText own style={s.body} numberOfLines={short ? 2 : 0}>
          {more}
        </AppText>
      )}
      <Under {...under} />
    </>
  );
}

/**
 * One message: the picture of what it is about, what happened, its event and its time, and a dot while it is unread, which
 * a screen reader hears first. The sentence is never cut: what it is about can stand at its end. An organizer's text shows
 * two lines where a tap leads to all of it; any other is the whole message, and a tap only marks it as read.
 */
function Message({
  item,
  came,
  day,
  onRead,
}: Readonly<{ item: NotificationItem; came: string; day: Day; onRead: () => void }>) {
  const { t } = useI18n();
  const to = leadsTo(item);
  const { said, more, from, own } = wordsOf(item);
  const unread = item.read ? "" : t("notifications.unread");
  const label = [unread, said, more, from, came].filter(Boolean).join(". ");
  const read = () => (item.read ? undefined : onRead());
  const row = {
    art: noticeArt(item.kind),
    title: said,
    whole: true,
    facts: <Facts more={more} short={own && to !== null} from={from} came={came} day={day} />,
    end: item.read ? null : <View style={s.dot} />,
  };
  if (to !== null)
    return (
      <Row
        {...row}
        label={label}
        onPress={() => {
          read();
          router.push(to);
        }}
      />
    );
  if (item.read) return <Row {...row} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={read}>
      <Row {...row} />
    </Pressable>
  );
}

/**
 * The place of one message. The one a tapped push was about comes into view, on a warmer ground. Beside an offer stands the
 * way out of offers (FR-1114, Apple 4.5.4), a button of its own that a screen reader reaches.
 */
function Place({
  item,
  named,
  children,
}: Readonly<{ item: NotificationItem; named: boolean; children: ReactNode }>) {
  const { t } = useI18n();
  const bring = useBring();
  const place = useRef<View>(null);
  useEffect(() => {
    if (named) bring(place.current);
  }, [named, bring]);
  return (
    <View ref={place} collapsable={false} style={[s.place, named && s.named]}>
      <View style={s.message}>{children}</View>
      {item.optOut ? (
        <RoundButton
          quiet
          icon="notifications-off-outline"
          label={t("notifications.optOut")}
          onPress={() => router.push("/settings/notifications")}
        />
      ) : null}
    </View>
  );
}

function Messages({ center, rows }: Readonly<{ center: Center; rows: Center["rows"] & {} }>) {
  const { t, language } = useI18n();
  const { row: named } = useLocalSearchParams<{ row?: string }>();
  const now = useClock();
  const zone = deviceZone();
  return byDay(rows, now, zone).map(({ day, rows: those }) => (
    <Section key={day} title={t(DAY_TITLE[day])}>
      <Rows>
        {those.map((item) => (
          <Place key={item.id} item={item} named={named === String(item.id)}>
            <Message
              item={item}
              came={cameAt(item.createdAt, day, now, zone, language)}
              day={day}
              onRead={() => center.markRead([item.id])}
            />
          </Place>
        ))}
      </Rows>
    </Section>
  ));
}

function More({ more, moreBusy, moreFailed }: Center) {
  const { t } = useI18n();
  if (more === null) return null;
  return moreFailed ? (
    <Failed onRetry={more} busy={moreBusy} size="section" />
  ) : (
    <Button kind="quiet" label={t("notifications.more")} busy={moreBusy} onPress={more} />
  );
}

function Own() {
  const { t } = useI18n();
  const center = useCenter();
  const unread = useUnread();
  const waiting = unread > 0 && center.rows !== null;
  return (
    <Screen
      title={t("notifications.title")}
      back="/home"
      scroll
      pull={center}
      action={
        waiting ? (
          <RoundButton
            icon="checkmark-done-outline"
            label={t("notifications.markAll")}
            onPress={() => center.markRead(null)}
          />
        ) : null
      }
    >
      <Loaded read={{ ...center, data: center.rows }}>
        {(rows) =>
          rows.length === 0 ? (
            <StateView pose="sleep" title={t("notifications.empty")} />
          ) : (
            <Messages center={center} rows={rows} />
          )
        }
      </Loaded>
      <More {...center} />
    </Screen>
  );
}

/**
 * The notification center (P16, FR-1104, FR-1824): every message Questify sent the player, newest first and by day,
 * whether or not a push reached the phone. `row` (from a tapped promotional push) names the message to look at.
 */
export function CenterScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  if (state.status === "signed_in") return <Own />;
  return (
    <Screen title={t("notifications.title")} back="/home" scroll>
      <ProfileGate />
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { fontSize: 15, lineHeight: 23 },
  small: { fontSize: 13, lineHeight: 20 },
  under: { flexDirection: "row", alignItems: "center", gap: 4 },
  from: { flexShrink: 1 },
  came: { flexShrink: 0 },
  place: { flexDirection: "row", alignItems: "center" },
  message: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.pine },
  named: { backgroundColor: c.page },
});
