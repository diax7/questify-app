import { EXPEDITION as c, formatNumber, TICKET_TEXT_MAX } from "@questify/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { api } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { Art } from "#src/art/Art.tsx";
import { HELP_ART } from "#src/art/meaning.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button, Field } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { canSendTicket, ticketStatusKey } from "#src/event/help.ts";
import { kindLabel } from "#src/help/center.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { ageOf } from "#src/operator/age.ts";
import { answerTicket, fetchTicket, type OperatorTicket } from "#src/operator/inbox.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { OwnWords } from "#src/operator/OwnWords.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import { Answered, useAnswer, useTell, useTrouble } from "#src/operator/use-answer.tsx";
import { useHere } from "#src/operator/use-every.ts";
import { useRead } from "#src/questify/use-read.ts";

/** What they sent along. A photo that cannot be shown leaves the words. */
function Photo({ url }: Readonly<{ url: string }>) {
  const { t } = useI18n();
  const { height } = useWindowDimensions();
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <View style={[s.photo, { height: Math.round(height * 0.38) }]}>
      <Image
        source={{ uri: url }}
        accessibilityLabel={t("photo.alt")}
        resizeMode="contain"
        style={s.picture}
        onError={() => setFailed(true)}
      />
    </View>
  );
}

type Shown = Readonly<{ ticket: OperatorTicket }>;

/** What kind of help, about which quest, and how long they have waited. */
function RequestHead({ ticket }: Shown) {
  const { t, language } = useI18n();
  const { createdAt, kind, quest, status } = ticket;
  const age = status === "closed" ? null : ageOf(createdAt, Date.now());
  return (
    <View style={s.head}>
      <Art name={HELP_ART[kind]} size={52} />
      <View style={s.words}>
        <AppText variant="title" style={s.kind}>
          {t(kindLabel(kind))}
        </AppText>
        {quest === null ? null : <AppText muted>{textIn(quest.title, language)}</AppText>}
      </View>
      {age === null ? null : (
        <AppText variant="label" muted>
          {t(age.unit, { count: formatNumber(age.count, language) })}
        </AppText>
      )}
    </View>
  );
}

/** Who asks, and what they wrote. */
function RequestWords({ ticket: { avatar, marked, text, username } }: Shown) {
  const { t } = useI18n();
  return (
    <Card>
      <View style={s.who}>
        <Avatar name={avatar} username={username ?? ""} size={36} />
        <AppText variant="label">
          {username === null ? t("submissions.deletedPlayer") : isolatedLtr(`@${username}`)}
        </AppText>
      </View>
      <OwnWords text={text} style={s.text} />
      {marked ? <Tag tone="bad" icon="alert-circle" label={t("tickets.marked")} /> : null}
    </Card>
  );
}

/** The request, and what was answered once it is closed. */
function Request({ ticket }: Shown) {
  const { t } = useI18n();
  const { photoUrl, reply, status } = ticket;
  return (
    <>
      <RequestHead ticket={ticket} />
      <RequestWords ticket={ticket} />
      {typeof photoUrl === "string" ? <Photo url={photoUrl} /> : null}
      {status === "closed" ? (
        <Card tone="plain">
          <Tag tone="good" icon="checkmark" label={t(ticketStatusKey(ticket))} />
          {reply === null ? null : <OwnWords text={reply} />}
        </Card>
      ) : null}
    </>
  );
}

/** One reply closes it, or it is solved without one. Each is sent under one key until the server has answered. */
function useReply(ticketId: string, leave: () => void) {
  const { t } = useI18n();
  const { eventId, keys } = useOperator();
  const { say, over } = useAnswer();
  const tell = useTell(say);
  const here = useHere();
  const [busy, setBusy] = useState(false);
  const send = async (reply: string | null) => {
    if (busy) return;
    const what = `reply:${ticketId}:${JSON.stringify(reply)}`;
    setBusy(true);
    const request = { eventId, ticketId, reply, key: keys.of(what) };
    const answer = await answerTicket(api.session, request);
    keys.answered(what, answer);
    if (!here.current) return;
    setBusy(false);
    if (answer.kind === "done")
      return say({ look: "green", word: t("operator.ticket.done") }, leave);
    if (answer.kind === "gone" || answer.kind === "moved") {
      const why = answer.kind === "gone" ? "alreadyClosed" : "moved";
      return say({ look: "orange", word: t(`operator.ticket.${why}`) }, leave);
    }
    tell(answer);
  };
  return { busy, send, over };
}

/** The words of the answer, and the way to close a request that needs none. */
function ReplyForm({
  reply,
  write,
  busy,
  solve,
}: Readonly<{
  reply: string;
  write: (reply: string) => void;
  busy: boolean;
  solve: () => Promise<void>;
}>) {
  const { t } = useI18n();
  const lost = useSignal() === "lost";
  const [solving, setSolving] = useState(false);
  return (
    <>
      <Field
        label={t("operator.ticket.reply")}
        info={t("operator.ticket.replyHint")}
        multiline
        maxLength={TICKET_TEXT_MAX}
        value={reply}
        editable={!busy}
        onChangeText={write}
        style={s.reply}
      />
      <Button
        kind="text"
        label={t("operator.ticket.solve")}
        disabled={lost || busy}
        onPress={() => setSolving(true)}
      />
      <Sheet
        visible={solving}
        title={t("operator.ticket.solve")}
        busy={busy}
        onClose={() => setSolving(false)}
        footer={
          <Button
            tall={56}
            label={t("operator.ticket.solve")}
            busy={busy}
            disabled={lost}
            onPress={() => void solve().then(() => setSolving(false))}
          />
        }
      >
        <AppText>{t("operator.ticket.solveConfirm")}</AppText>
      </Sheet>
    </>
  );
}

/** The request as the server has it now. */
function useTicket(ticketId: string) {
  const { eventId } = useOperator();
  const trouble = useTrouble();
  return useRead(async () => {
    const answer = await fetchTicket(api.session, eventId, ticketId);
    if (answer.kind === "ticket" || answer.kind === "moved") return answer;
    trouble(answer);
    return null;
  }, [eventId, ticketId]);
}

/**
 * One request for help in staff mode (FR-338, T-310). When someone on the team was faster, or the request moved to
 * Questify, the page says so and goes back to the Inbox.
 */
function TicketPage() {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const { ticketId } = useLocalSearchParams<{ ticketId: string }>();
  const inbox = `/operator/${eventId}/inbox` as const;
  const leave = () => (router.canGoBack() ? router.back() : router.replace(inbox));
  const { busy, send, over } = useReply(ticketId, leave);
  const read = useTicket(ticketId);
  const lost = useSignal() === "lost";
  const [reply, setReply] = useState("");
  const open = read.data?.kind === "ticket" && read.data.ticket.status === "open";
  const button = (
    <Button
      tall={56}
      label={t("operator.ticket.send")}
      busy={busy}
      disabled={lost || busy || !canSendTicket(reply)}
      onPress={() => void send(reply)}
    />
  );
  return (
    <Answered over={over}>
      <Screen
        title={t("operator.ticket.title")}
        back={inbox}
        scroll
        pull={read}
        footer={open ? button : undefined}
      >
        <Loaded read={read} rows={2}>
          {(data) =>
            data.kind === "moved" ? (
              <StateView
                art="op-inbox"
                title={t("operator.ticket.moved")}
                action={{ label: t("operator.inbox"), onPress: leave }}
              />
            ) : (
              <Request ticket={data.ticket} />
            )
          }
        </Loaded>
        {open ? (
          <ReplyForm reply={reply} write={setReply} busy={busy} solve={() => send(null)} />
        ) : null}
      </Screen>
    </Answered>
  );
}

/** Locked while practice mode is on (ADR-250): this tool writes real records. */
export default function TicketScreen() {
  const { eventId } = useOperator();
  return (
    <PracticeLocked title="operator.ticket.title" back={`/operator/${eventId}/inbox`}>
      <TicketPage />
    </PracticeLocked>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  words: { flex: 1 },
  kind: { fontSize: 20, lineHeight: 30 },
  who: { flexDirection: "row", alignItems: "center", gap: 10 },
  text: { fontSize: 18, lineHeight: 28 },
  photo: { width: "100%", borderRadius: 20, overflow: "hidden", backgroundColor: c.night },
  picture: { width: "100%", height: "100%" },
  reply: { minHeight: 96, textAlignVertical: "top" },
});
