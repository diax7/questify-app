import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, formatNumber, type MessageKey } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSignal } from "#src/api/signal.ts";
import { questArt } from "#src/art/meaning.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button, Field } from "#src/components/Controls.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { completedText } from "#src/event/amount.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { OwnWords } from "#src/operator/OwnWords.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import { Tool } from "#src/operator/Tool.tsx";
import { REJECT_REASONS } from "#src/operator/reject-reasons.ts";
import { canReject, type ReviewItem } from "#src/operator/review.ts";
import { Answered, useAnswer } from "#src/operator/use-answer.tsx";
import { useReview, type Decision, type Verdict } from "#src/operator/use-review.ts";

const REASON_MAX = 300;

type Photo = Readonly<{
  url: string;
  again: Readonly<{ retry: () => void; retrying: boolean }>;
  /** It is there to be looked at. */
  onSeen: () => void;
}>;

/** The photo of an answer: always the same frame, so nothing moves from one answer to the next. */
function ReviewPhoto({ url, again, onSeen }: Photo) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const [link, setLink] = useState(url);
  const [failed, setFailed] = useState(false);
  const [there, setThere] = useState(false);
  // A photo that is there stays; one that did not come is asked for anew as soon as there is a new link.
  if (failed && link !== url) {
    setLink(url);
    setFailed(false);
  }
  const frame = { height: Math.round(Math.min((width * 4) / 3, height * 0.5)) };
  return (
    <View style={[s.photo, frame]}>
      {failed ? (
        <View style={s.failed}>
          <Failed size="section" onRetry={again.retry} busy={again.retrying} />
        </View>
      ) : (
        <Image
          source={{ uri: link }}
          accessibilityLabel={t("photo.alt")}
          resizeMode="contain"
          style={s.picture}
          onLoad={() => {
            setThere(true);
            onSeen();
          }}
          onError={() => setFailed(true)}
        />
      )}
      {there || failed ? null : (
        <View style={StyleSheet.absoluteFill}>
          <Loading>
            <Bone {...frame} radius={20} />
          </Loading>
        </View>
      )}
    </View>
  );
}

/** For which quest, by whom, and what it pays. */
function AnswerFacts({ item }: Readonly<{ item: ReviewItem }>) {
  const { t, language } = useI18n();
  const { terms } = useOperator();
  const { avatar, points, questTitle, username } = item;
  return (
    <View style={s.who}>
      <Avatar name={avatar} username={username ?? ""} size={48} />
      <View style={s.words}>
        <AppText variant="label" style={s.quest}>
          {textIn(questTitle, language)}
        </AppText>
        <AppText muted>
          {username === null ? t("submissions.deletedPlayer") : isolatedLtr(`@${username}`)}
        </AppText>
      </View>
      <Tag tone="hot" label={completedText(t, terms, language, points)} />
    </View>
  );
}

const { counted, lost, refused } = c.result;
const VERDICTS: Readonly<
  Record<Verdict["what"], Readonly<{ ground: string; icon?: LineIcon; word?: MessageKey }>>
> = {
  approve: { ground: counted.ground, icon: "checkmark", word: "crew.approved" },
  reject: { ground: refused.ground, icon: "close", word: "crew.rejected" },
  gone: { ground: lost.ground },
};

/** What became of this answer, on its upper edge, for as long as it still stands there. */
function Stamped({ verdict }: Readonly<{ verdict: Verdict | null }>) {
  const { t } = useI18n();
  const look = verdict === null ? null : VERDICTS[verdict.what];
  return (
    <View accessibilityLiveRegion="polite" pointerEvents="none" style={s.edge}>
      {look === null ? null : (
        <View style={[s.verdict, { backgroundColor: look.ground }]}>
          <OnTone tone="night">
            {look.icon === undefined ? null : (
              <Ionicons name={look.icon} size={18} color={c.cream} aria-hidden />
            )}
            <AppText variant="label" maxFontSizeMultiplier={1.4} style={s.stamp}>
              {look.word === undefined ? (verdict?.words ?? t("crew.decided")) : t(look.word)}
            </AppText>
          </OnTone>
        </View>
      )}
    </View>
  );
}

/** What was written. A photo may come without words; an answer without either lost them with its account. */
function AnswerWords({ text, alone }: Readonly<{ text: string | null; alone: boolean }>) {
  const { t } = useI18n();
  if (text === null && !alone) return null;
  const style = alone ? s.answer : null;
  return (
    <Card>
      {text === null ? (
        <AppText style={style}>{t("submissions.erased")}</AppText>
      ) : (
        <OwnWords text={text} style={style} />
      )}
    </Card>
  );
}

/** One answer: what was sent, its facts, and in its last moment here what became of it. */
function Answer({
  item,
  photoUrl,
  verdict,
  ...photo
}: Omit<Photo, "url"> &
  Readonly<{ item: ReviewItem; photoUrl: string | null; verdict: Verdict | null }>) {
  const { t } = useI18n();
  return (
    <View style={s.whole}>
      {photoUrl === null ? null : <ReviewPhoto url={photoUrl} {...photo} />}
      <AnswerWords text={item.text} alone={photoUrl === null} />
      <AnswerFacts item={item} />
      {item.marked ? (
        <Tag tone="bad" icon="alert-circle" label={t("operator.review.marked")} />
      ) : null}
      <Stamped verdict={verdict} />
    </View>
  );
}

/** How many wait. */
function Waiting({ waiting, more }: Readonly<{ waiting: number; more: boolean }>) {
  const { t, language } = useI18n();
  const count = formatNumber(waiting, language);
  return (
    <AppText variant="label" style={s.count}>
      {t("operator.stationToday.waiting", { count: more ? isolatedLtr(`${count}+`) : count })}
    </AppText>
  );
}

/** Why not: one tap on a reason sends it. The person reads it, so "Something else" asks for the words (FR-325). */
function RejectSheet({
  visible,
  final,
  busy,
  onClose,
  reject,
}: Readonly<{
  visible: boolean;
  /** This answer was the only one its quest takes. */
  final: boolean;
  busy: boolean;
  onClose: () => void;
  reject: (reason: string) => void;
}>) {
  const { t } = useI18n();
  const off = useSignal() === "lost" || busy;
  const [own, setOwn] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  return (
    <Sheet
      visible={visible}
      title={t("operator.review.reason")}
      busy={busy}
      onClose={onClose}
      footer={
        own === null ? undefined : (
          <Button
            kind="danger"
            tall={56}
            label={t("operator.review.reject")}
            busy={busy && sent === null}
            disabled={off || !canReject(own)}
            onPress={() => reject(own.trim())}
          />
        )
      }
    >
      {final ? (
        <View style={s.final}>
          <Tag tone="bad" icon="alert-circle" label={t("crew.rejectFinal")} />
        </View>
      ) : null}
      <View style={s.reasons}>
        {REJECT_REASONS.map((reason) => (
          <Button
            key={reason}
            kind="quiet"
            tall={56}
            label={t(reason)}
            busy={busy && sent === reason}
            disabled={off}
            onPress={() => {
              setSent(reason);
              reject(t(reason));
            }}
          />
        ))}
        <Button
          kind="quiet"
          tall={56}
          label={t("reports.reason.other")}
          selected={own !== null}
          disabled={off}
          onPress={() => {
            setSent(null);
            setOwn((now) => (now === null ? "" : null));
          }}
        />
      </View>
      {own === null ? null : (
        <Field
          label={t("operator.review.reason")}
          autoFocus
          multiline
          maxLength={REASON_MAX}
          value={own}
          onChangeText={setOwn}
          style={s.reason}
        />
      )}
    </Sheet>
  );
}

function ReviewBones() {
  const { height } = useWindowDimensions();
  return (
    <Loading>
      <Bone width={130} height={22} />
      <Bone height={Math.round(height * 0.4)} radius={20} />
      <Bone height={56} />
    </Loading>
  );
}

/** The two decisions, under the thumb. Nobody says yes to a photo that is still coming, or never came. */
function Decide({
  at,
  seen,
  approve,
  reject,
}: Readonly<{
  at: ReturnType<typeof useReview>;
  /** The answer whose photo has been there. */
  seen: string | null;
  approve: () => void;
  reject: () => void;
}>) {
  const { t } = useI18n();
  const { busy, current, photoUrl } = at;
  const off = useSignal() === "lost" || busy !== null;
  const unseen = photoUrl !== null && seen !== current?.id;
  return (
    <View style={s.decide}>
      <View style={s.half}>
        <Button
          kind="quiet"
          tall={64}
          label={t("operator.review.reject")}
          disabled={off}
          onPress={reject}
        />
      </View>
      <View style={s.half}>
        <Button
          tall={64}
          label={t("operator.review.approve")}
          busy={busy === "approve"}
          disabled={off || unseen}
          onPress={approve}
        />
      </View>
    </View>
  );
}

/** Nothing left to look at. */
function AllReviewed({ inbox }: Readonly<{ inbox: `/operator/${string}/inbox` }>) {
  const { t } = useI18n();
  return (
    <StateView
      pose="cheer"
      title={t("operator.review.empty")}
      action={{
        label: t("operator.inbox"),
        onPress: () => (router.canGoBack() ? router.back() : router.replace(inbox)),
      }}
    />
  );
}

/**
 * The operator's review queue (FR-324, FR-325): one answer at a time, oldest first, or the one the Inbox opened. Approve
 * and Reject stay under the thumb and never move.
 */
function Review() {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const { say, over } = useAnswer();
  const at = useReview(say);
  const { read, current, busy, verdict, waiting, more } = at;
  const [why, setWhy] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  const inbox = `/operator/${eventId}/inbox` as const;
  const decide = (decision: Decision, reason?: string) =>
    void at.decide(decision, reason).then(() => setWhy(false));
  return (
    <Answered over={over}>
      <Screen
        title={t("operators.ability.review")}
        back={inbox}
        scroll
        pull={read}
        footer={
          current === null ? undefined : (
            <Decide
              at={at}
              seen={seen}
              approve={() => decide("approve")}
              reject={() => setWhy(verdict === null)}
            />
          )
        }
      >
        <Tool read={read} art={questArt("submission").icon} outline={<ReviewBones />}>
          {() =>
            current === null ? (
              <AllReviewed inbox={inbox} />
            ) : (
              <>
                <Waiting waiting={waiting} more={more} />
                <Answer
                  key={current.id}
                  item={current}
                  photoUrl={at.photoUrl}
                  verdict={verdict}
                  again={read}
                  onSeen={() => setSeen(current.id)}
                />
              </>
            )
          }
        </Tool>
        {/* A new sheet for each answer: nobody's reason is left over from the one before. */}
        <RejectSheet
          key={current?.id ?? "none"}
          visible={why && current !== null}
          final={current?.final === true}
          busy={busy === "reject"}
          onClose={() => setWhy(false)}
          reject={(reason) => decide("reject", reason)}
        />
      </Screen>
    </Answered>
  );
}

/** Locked while practice mode is on (ADR-250): this tool writes real records. */
export default function ReviewScreen() {
  const { eventId } = useOperator();
  return (
    <PracticeLocked title="operators.ability.review" back={`/operator/${eventId}/inbox`}>
      <Review />
    </PracticeLocked>
  );
}

const s = StyleSheet.create({
  photo: { width: "100%", borderRadius: 20, overflow: "hidden", backgroundColor: c.night },
  picture: { width: "100%", height: "100%" },
  failed: { flex: 1, justifyContent: "center", backgroundColor: c.ivory },
  answer: { fontSize: 20, lineHeight: 31 },
  who: { flexDirection: "row", alignItems: "center", gap: 12 },
  words: { flex: 1 },
  quest: { fontSize: 16, lineHeight: 24 },
  count: { fontSize: 16, lineHeight: 28 },
  whole: { gap: 16 },
  // On the upper edge of the answer, half over it, where its photo or its words begin.
  edge: { position: "absolute", top: -14, end: 16, start: 16, alignItems: "flex-end" },
  verdict: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 28,
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 14,
    boxShadow: "0 2px 7px #3A241040",
  },
  stamp: { flexShrink: 1, fontSize: 15, lineHeight: 22 },
  final: { flexDirection: "row" },
  reasons: { gap: 8 },
  reason: { minHeight: 92, textAlignVertical: "top" },
  decide: { flexDirection: "row", gap: 12 },
  half: { flex: 1 },
});
