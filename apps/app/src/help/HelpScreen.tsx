import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import type { MyTicket } from "#src/event/help.ts";
import { readMyEvents } from "#src/event/launch.ts";
import { Faq } from "#src/help/Faq.tsx";
import { TicketCenter } from "#src/help/TicketCenter.tsx";
import { useRequests } from "#src/help/use-requests.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useRead } from "#src/questify/use-read.ts";

/** What stands at the end of "Your requests": a dot with the number of new answers, or how many requests there are. */
function Waiting({ tickets, unread }: Readonly<{ tickets: number; unread: number }>) {
  const { language } = useI18n();
  const count = unread > 0 ? unread : tickets;
  if (count === 0) return null;
  return (
    <View style={s.waiting}>
      {unread === 0 ? null : <View style={s.dot} />}
      <AppText variant="label" style={s.count}>
        {formatNumber(count, language)}
      </AppText>
    </View>
  );
}

const unreadIn = (tickets: readonly MyTicket[]): number =>
  tickets.filter(({ unread }) => unread).length;

/** `unreadBefore` is how many new answers there are by the player's profile, until the requests themselves are read. */
function Own({ unreadBefore }: Readonly<{ unreadBefore: number }>) {
  const { t, language } = useI18n();
  const mine = useRequests();
  const events = useRead(async () => {
    const answer = await api.session.request({ method: "GET", path: "/v1/me/events" });
    return answer.kind === "ok" ? (readMyEvents(answer.body) ?? null) : null;
  }, []);
  const unread = mine.data === null ? unreadBefore : unreadIn(mine.data);
  const answered = unread > 0;
  const news = `${t("profile.requests")}. ${t("me.newReply")}: ${formatNumber(unread, language)}`;
  const requests = (
    <Rows>
      <Row
        art={IDEA_ART.help}
        title={t("profile.requests")}
        label={answered ? news : undefined}
        end={<Waiting tickets={mine.data?.length ?? 0} unread={unread} />}
        onPress={() => router.push("/requests")}
      />
    </Rows>
  );
  const pull = () => {
    mine.pull();
    events.pull();
  };
  return (
    <Screen
      title={t("help.title")}
      back="/profile"
      scroll
      pull={{ pulling: mine.pulling || events.pulling, pull }}
    >
      {answered ? requests : null}
      <TicketCenter
        event={null}
        events={events}
        onSent={mine.retry}
        // Outside an event nothing is sent to one.
        onOff={() => undefined}
      />
      {answered ? null : requests}
      <Faq />
    </Screen>
  );
}

/**
 * Get help from the profile (T-312, FR-1822): App problem and Suggestion go to Questify, also from a player in no event;
 * the ways to an event's team go on inside that event. An answer nobody has read stands first.
 */
export function HelpScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  if (state.status !== "signed_out")
    return <Own unreadBefore={state.status === "signed_in" ? (state.me?.help?.unread ?? 0) : 0} />;
  return (
    <Screen title={t("help.title")} back="/profile" scroll>
      <ProfileGate />
    </Screen>
  );
}

const s = StyleSheet.create({
  waiting: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.pine },
  count: { fontSize: 16, lineHeight: 26 },
});
