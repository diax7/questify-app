import { EXPEDITION as c, joinList } from "@questify/shared";
import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { HELP_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { ticketStatusKey, type MyTicket } from "#src/event/help.ts";
import { deviceZone, whenText } from "#src/event/when.ts";
import { kindLabel, replyFromKey } from "#src/help/center.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { OwnWords } from "#src/operator/OwnWords.tsx";
import { textIn } from "#src/i18n/text.ts";

/** What a request is about: its event in the profile, its quest, and on the player's own report the name in it. */
function useAbout(ticket: MyTicket, withEvent: boolean): string[] {
  const { t, language } = useI18n();
  const reported =
    ticket.reportedUsername === null
      ? t("help.reportedDeleted")
      : t("help.reportedName", { username: ticket.reportedUsername });
  const lines = [
    withEvent && ticket.event !== null ? textIn(ticket.event.name, language) : "",
    ticket.quest === null
      ? ""
      : t("help.aboutQuest", { quest: textIn(ticket.quest.title, language) }),
    ticket.kind === "report_player" ? reported : "",
  ];
  return lines.filter((line) => line !== "");
}

/** What somebody wrote; each paragraph starts from the side its own words run from. */
function Message({ text }: Readonly<{ text: string }>) {
  const paragraphs = text.split("\n").map((words, place) => ({ words, place }));
  return (
    <View>
      {paragraphs.map(({ words, place }) => (
        <OwnWords key={place} text={words} />
      ))}
    </View>
  );
}

/** One word on where it stands: that a reply waits there, until it is read, and from then on what became of it. */
function Standing({ ticket }: Readonly<{ ticket: MyTicket }>) {
  const { t } = useI18n();
  if (ticket.unread) return <Tag tone="hot" label={t("me.newReply")} />;
  return (
    <Tag tone={ticket.status === "open" ? "calm" : "good"} label={t(ticketStatusKey(ticket))} />
  );
}

/**
 * One request: its kind, where it stands ("With the Questify team" while escalated), what it is about, the player's own
 * words, and the reply signed by team (never a person). The card shines while its reply is unread.
 */
export function RequestCard({
  ticket,
  withEvent = false,
  named = false,
}: Readonly<{
  ticket: MyTicket;
  withEvent?: boolean;
  /** The page was opened for this one: it comes into view. */
  named?: boolean;
}>) {
  const { t, language } = useI18n();
  const about = useAbout(ticket, withEvent);
  const bring = useBring();
  const place = useRef<View>(null);
  useEffect(() => {
    if (named) bring(place.current);
  }, [named, bring]);
  return (
    <View ref={place} collapsable={false} testID={`request-${ticket.id}`}>
      <Card tone={ticket.unread ? "glow" : "ivory"} style={s.card}>
        <View style={s.head}>
          <Art name={HELP_ART[ticket.kind]} size={36} />
          <AppText variant="label" style={s.kind}>
            {t(kindLabel(ticket.kind))}
          </AppText>
          <Standing ticket={ticket} />
        </View>
        {about.length === 0 ? null : (
          <AppText muted style={s.about}>
            {joinList(about, language)}
          </AppText>
        )}
        <Message text={ticket.text} />
        <AppText muted style={s.time}>
          {whenText(ticket.createdAt, Date.now(), deviceZone(), language)}
        </AppText>
        {ticket.reply === null ? null : (
          <View style={s.reply}>
            <AppText variant="label" style={s.from}>
              {t(replyFromKey(ticket))}
            </AppText>
            <Message text={ticket.reply} />
          </View>
        )}
      </Card>
    </View>
  );
}

/** Your requests in an event (FR-338), newest first. */
export function RequestList({ tickets }: Readonly<{ tickets: readonly MyTicket[] }>) {
  const { t } = useI18n();
  if (tickets.length === 0) return null;
  return (
    <Section title={t("help.mine")}>
      {tickets.map((ticket) => (
        <RequestCard key={ticket.id} ticket={ticket} />
      ))}
    </Section>
  );
}

const s = StyleSheet.create({
  card: { gap: 8 },
  head: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  kind: { flexGrow: 1, fontSize: 17, lineHeight: 26 },
  about: { fontSize: 14, lineHeight: 22 },
  time: { fontSize: 13, lineHeight: 20 },
  // The answer lies in the request like a slip of paper of its own.
  reply: {
    gap: 2,
    marginTop: 4,
    padding: 12,
    borderRadius: 14,
    backgroundColor: c.page,
  },
  from: { fontSize: 13, lineHeight: 20, color: c.pine },
});
