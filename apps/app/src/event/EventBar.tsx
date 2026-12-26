import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, playerTabs } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { Note } from "#src/components/Note.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { eventName } from "#src/event/event-name.ts";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { chip, PurseChip } from "#src/event/PurseChip.tsx";
import { useBalance } from "#src/event/purse.ts";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useUnread } from "#src/push/unread-store.ts";

/** The event's logo, or Questify's mark while there is none to show. */
function EventMark({ size, name }: Readonly<{ size: number; name: string }>) {
  const { eventId, images } = useEvent();
  return (
    <OrganizerImage
      eventId={eventId}
      imageId={images.logo}
      label={name}
      size="small"
      style={{ width: size, height: size, borderRadius: size / 4 }}
      resizeMode="contain"
      fallback={<Art name="mark" size={size} />}
    />
  );
}

/** Which event this is; a tap lists the player's other events and the way out. */
function EventSwitch({ named }: Readonly<{ named: boolean }>) {
  const { t, language } = useI18n();
  const { eventId, events, knownName } = useEvent();
  const [open, setOpen] = useState(false);
  const current = events?.find((event) => event.id === eventId);
  const name = current === undefined ? (knownName ?? "") : eventName(current, language);
  const go = (path: string) => {
    setOpen(false);
    router.replace(path);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("eventPill.label", { name })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [s.chip, s.event, pressed && s.pressed]}
      >
        <EventMark size={28} name={name} />
        {named && name !== "" ? (
          <AppText
            variant="label"
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
            style={[s.ink, s.name]}
          >
            {name}
          </AppText>
        ) : null}
        <Ionicons name="chevron-down" size={15} color={c.leather} />
      </Pressable>
      <Sheet visible={open} title={t("eventPill.title")} onClose={() => setOpen(false)}>
        <Rows>
          <Row art="mark" title={name} selected onPress={() => setOpen(false)} />
          <Row art="tab-camp" title={t("eventPill.home")} onPress={() => go("/home")} />
          {(events ?? [])
            .filter((event) => event.id !== eventId)
            .map((event) => (
              <Row
                key={event.id}
                art="mark"
                title={eventName(event, language)}
                facts={
                  event.status === "active" ? undefined : (
                    <Tag tone="hot" label={t(`players.status.${event.status}`)} />
                  )
                }
                onPress={() => go(`/event/${event.id}`)}
              />
            ))}
        </Rows>
      </Sheet>
    </>
  );
}

/** What can be spent, on the way to where it came from. It stands on every tab, so earned points always have somewhere to land. */
function Purse() {
  const { eventId, featureOn, layout } = useEvent();
  const balance = useBalance(eventId);
  const shop = playerTabs(featureOn, layout.bar).some((item) => item.tab === "rewards");
  if (balance === null || !shop) return null;
  return <PurseChip key={eventId} balance={balance} onPress={() => openWay("history", eventId)} />;
}

/** What is new, with a dot while something is unread. Home's header has the same one. */
export function Bell() {
  const { t } = useI18n();
  const unread = useUnread();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(unread > 0 ? "notifications.bellNew" : "notifications.bell")}
      hitSlop={2}
      onPress={() => router.push("/notifications")}
      style={({ pressed }) => [s.chip, s.round, pressed && s.pressed]}
    >
      <Art name="bell" size={27} />
      {unread > 0 ? <View style={s.dot} /> : null}
    </Pressable>
  );
}

function Me() {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  const answered = (me?.help?.unread ?? 0) > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("nav.profile")}
      accessibilityHint={answered ? t("notifications.bellNew") : undefined}
      hitSlop={2}
      onPress={() => router.navigate(`/event/${eventId}/profile`)}
      style={({ pressed }) => [s.me, pressed && s.pressed]}
    >
      {me === undefined ? (
        <View style={s.nobody} />
      ) : (
        <Avatar name={me.avatar} username={me.username} size={44} equipment={me.equipment} />
      )}
      {answered ? <View style={s.dot} /> : null}
    </Pressable>
  );
}

/** Why play is paused (T-703b, FR-1771), in the words Questify wrote; it stands under the bar on every tab. */
export function PausedNote() {
  const { maintenance } = useEvent();
  const { language } = useI18n();
  return maintenance === null ? null : (
    <Note art={IDEA_ART.time} text={maintenance[language]} alert />
  );
}

/**
 * The top of every event tab (ADR-844): which event this is, what you can spend, what is new, and you. The four stand in
 * the same place everywhere. `paper` fades the page's own colour in behind them once something scrolls below. On the
 * player's `own` page nothing leads to where they are: their place stays free, and the others keep theirs.
 */
export function EventBar({
  named = true,
  own = false,
  paper,
}: Readonly<{
  named?: boolean;
  own?: boolean;
  paper?: Animated.AnimatedInterpolation<number>;
}>) {
  const { width } = useWindowDimensions();
  return (
    <View style={s.bar}>
      {paper === undefined ? null : (
        <Animated.View pointerEvents="none" style={[s.paper, { opacity: paper }]} />
      )}
      <EventSwitch named={named && width >= 340} />
      <View style={s.gap} />
      <Purse />
      <Bell />
      {own ? <View style={s.me} /> : <Me />}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  paper: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    // Behind the phone's status bar as well.
    top: -80,
    backgroundColor: c.paper,
    borderBottomWidth: 1,
    borderColor: c.rule,
  },
  gap: { flex: 1, minWidth: 4 },
  chip,
  event: { flexShrink: 1, paddingStart: 8 },
  name: { flexShrink: 1, fontSize: 14, lineHeight: 20 },
  ink: { color: c.ink },
  round: { width: 44, paddingHorizontal: 0 },
  me: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  // The player's own face, or none yet: never somebody else's.
  nobody: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.cream,
  },
  pressed: { transform: [{ scale: 0.95 }] },
  dot: {
    position: "absolute",
    top: 1,
    end: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: c.error,
    borderWidth: 2,
    borderColor: c.cream,
  },
});
