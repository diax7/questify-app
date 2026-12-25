import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { useClock } from "#src/event/use-clock.ts";
import { useGround } from "#src/home/ground.ts";
import { startFact } from "#src/home/now-facts.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { EventCover } from "#src/join/EventCover.tsx";
import type { Invitation } from "#src/join/join-api.ts";

/** A ticket with the player's name on the guest list: the event's place on the stub to tear off, its name and its start. */
function Ticket({ event }: Pick<Invitation, "event">) {
  const { t, language, rtl } = useI18n();
  const clock = useClock();
  const ground = useGround();
  const when = startFact(event, clock, t, language)?.label;
  const name = textIn(event.name, language);
  return (
    <Card
      bare
      style={s.ticket}
      onPress={() => router.push({ pathname: "/invite/[eventId]", params: { eventId: event.id } })}
    >
      <View style={s.stub}>
        <EventCover event={{ id: event.id, name: event.name, banner: null }} />
      </View>
      <View style={s.tear} />
      <View style={s.words}>
        <View style={s.lead}>
          <Art name={IDEA_ART.invitation} size={22} />
          <AppText variant="label" style={s.kind}>
            {t("invitations.title")}
          </AppText>
        </View>
        <AppText variant="title" numberOfLines={2} style={s.name}>
          {name}
        </AppText>
        {when === undefined ? null : (
          <AppText muted style={s.when}>
            {when}
          </AppText>
        )}
      </View>
      <Ionicons
        name={rtl ? "chevron-back" : "chevron-forward"}
        size={18}
        color={c.leather}
        style={s.way}
        aria-hidden
      />
      <View style={[s.notch, s.above, { backgroundColor: ground }]} />
      <View style={[s.notch, s.below, { backgroundColor: ground }]} />
    </Card>
  );
}

/** The invitations (FR-133): events whose guest list holds the player. Nothing at all when there are none. */
export function Invitations({ invitations }: Readonly<{ invitations: readonly Invitation[] }>) {
  return (
    <>
      {invitations.map(({ event }) => (
        <Ticket key={event.id} event={event} />
      ))}
    </>
  );
}

const STUB = 84;

const s = StyleSheet.create({
  ticket: { flexDirection: "row", alignItems: "stretch", minHeight: 96, paddingEnd: 14 },
  stub: {
    width: STUB,
    overflow: "hidden",
    backgroundColor: c.sand,
  },
  tear: {
    width: 0,
    marginVertical: 12,
    borderStartWidth: 2,
    borderStyle: "dashed",
    borderColor: c.rule,
  },
  words: { flex: 1, justifyContent: "center", gap: 1, paddingVertical: 12, paddingHorizontal: 14 },
  lead: { flexDirection: "row", alignItems: "center", gap: 6 },
  kind: { color: c.brassInk, fontSize: 13, lineHeight: 19 },
  name: { fontSize: 17, lineHeight: 25 },
  when: { fontSize: 14, lineHeight: 21 },
  way: { alignSelf: "center" },
  notch: { position: "absolute", start: STUB - 8, width: 18, height: 18, borderRadius: 9 },
  above: { top: -10 },
  below: { bottom: -10 },
});
