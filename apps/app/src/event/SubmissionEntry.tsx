import {
  REJECTION_WORDS,
  SUBMISSION_TEXT_MAX,
  formatNumber,
  type MessageKey,
} from "@questify/shared";
import { useState, type ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Note } from "#src/components/Note.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { LongField } from "#src/event/LongField.tsx";
import { PhotoField } from "#src/event/PhotoField.tsx";
import { acceptsOf, CAPTION_MAX, canSendPhoto } from "#src/event/photos.ts";
import { OnScreenSwitch } from "#src/event/PhotoWall.tsx";
import type { PlayFailure } from "#src/event/plays.ts";
import { QuestOutcome } from "#src/event/QuestOutcome.tsx";
import type { Quest } from "#src/event/quests-api.ts";
import { SendButton } from "#src/event/SendButton.tsx";
import { PhotoSwitch, SentAnswer } from "#src/event/SentAnswer.tsx";
import {
  fieldLabelKey,
  guidelinesAccepted,
  showsBox,
  showsClosedNote,
} from "#src/event/submission-entry.ts";
import {
  acceptGuidelines,
  fetchMySubmissions,
  photoChoicesFor,
  sentAnswer,
  submissionStep,
  type MySubmissions,
  type SubmissionStep,
  type Why,
} from "#src/event/submissions.ts";
import { useAnswer } from "#src/event/use-answer.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { webPageUrl, type WebPage } from "#src/legal/web-pages.ts";
import { reasonIn } from "#src/operator/reject-reasons.ts";
import { showAlert } from "#src/platform/alert.ts";
import { useRead } from "#src/questify/use-read.ts";

/** The guidelines and the terms, accepted once before a first answer, and again when they changed (FR-1706). */
function Guidelines({ again, onAccepted }: Readonly<{ again: boolean; onAccepted: () => void }>) {
  const { t, language } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<PlayFailure | null>(null);
  const open = (id: WebPage) =>
    void Linking.openURL(webPageUrl(language, id)).catch(() => showAlert(t("home.link.failed")));
  const accept = async () => {
    setBusy(true);
    const failure = await acceptGuidelines({ session: api.session, store: keyValueStore });
    setBusy(false);
    setFailed(failure);
    if (failure === null) onAccepted();
  };
  return (
    <>
      <View style={s.words}>
        <AppText variant="label" accessibilityRole="header">
          {t(again ? "submission.guidelines" : "submission.guidelinesTitle")}
        </AppText>
        <AppText>{t("submission.guidelinesBody")}</AppText>
      </View>
      <Rows>
        <Row
          icon="people-outline"
          title={t("submission.guidelines")}
          onPress={() => open("community_guidelines")}
        />
        <Row
          icon="document-text-outline"
          title={t("signIn.terms")}
          onPress={() => open("terms_of_use")}
        />
      </Rows>
      <QuestOutcome answer={failed} />
      <Button label={t("signIn.accept")} busy={busy} onPress={() => void accept()} />
    </>
  );
}

type Rejected = Extract<SubmissionStep, { kind: "rejected" }>;

/** Why an answer does not count, in the team's own words: they say what to do better, so they are what stands out. */
function Verdict({
  tag,
  reason,
  closed = false,
}: Readonly<{
  tag: string;
  reason: string;
  /** The quest takes no other answer. */
  closed?: boolean;
}>) {
  const { t } = useI18n();
  return (
    <Card tone="plain">
      <Tag tone="bad" label={tag} />
      {reason === "" ? null : (
        <AppText variant="label" style={s.reason}>
          {reason}
        </AppText>
      )}
      {closed ? <AppText muted>{t("submission.closed")}</AppText> : null}
    </Card>
  );
}

const whyIn = ({ reason, usual }: Why, t: (key: MessageKey) => string): string =>
  usual === null ? reasonIn(reason ?? "", t) : t(REJECTION_WORDS[usual]);

/** An answer that was not taken: the team's reason, or that the player had left. */
function NotTaken({ step }: Readonly<{ step: Rejected }>) {
  const { t } = useI18n();
  const reason = step.system ? t("submission.left") : whyIn(step, t);
  return <Verdict tag={t("moment.notAccepted")} reason={reason} closed={showsClosedNote(step)} />;
}

/** What the event's team said about the player's latest answer, or that it is with them. */
function Standing({ quest, step }: Readonly<{ quest: Quest; step: SubmissionStep }>) {
  const { t, language } = useI18n();
  switch (step.kind) {
    case "write":
      return null;
    case "pending":
      // Its page says so at the top as soon as the list of quests knows it too.
      return quest.waiting > 0 ? null : (
        <Note
          art={IDEA_ART.time}
          text={t("submission.pending", { points: formatNumber(step.points, language) })}
        />
      );
    case "removed":
      return <Verdict tag={t("moment.answerRemoved")} reason={whyIn(step, t)} />;
    case "rejected":
      return <NotTaken step={step} />;
  }
}

/** A part of the form under its name, with who sees what is sent behind an info button (FR-205). */
function Part({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  const { t } = useI18n();
  return (
    <View style={s.part}>
      <InfoTip info={t("submission.private")} subject={label}>
        <AppText variant="label">{label}</AppText>
      </InfoTip>
      {children}
    </View>
  );
}

type Answer = ReturnType<typeof useAnswer>;

/** The photo of an answer, and whether it may be shown at the event. */
function PhotoPart({
  label,
  wall,
  answer,
}: Readonly<{ label: string | null; wall: boolean; answer: Answer }>) {
  const { photos, waits } = answer;
  const picker = <PhotoField state={photos} disabled={waits} />;
  return (
    <>
      {label === null ? picker : <Part label={label}>{picker}</Part>}
      {wall && photos.photo !== null ? (
        <Card tone="plain">
          <OnScreenSwitch on={answer.onScreen} disabled={waits} onChange={answer.setOnScreen} />
        </Card>
      ) : null}
    </>
  );
}

/** The words of an answer: the answer itself, or a line under its photo. */
function Words({ label, answer }: Readonly<{ label: string | null; answer: Answer }>) {
  const { t } = useI18n();
  const own =
    label === null
      ? { label: t("photo.caption"), max: CAPTION_MAX, low: true }
      : { label, max: SUBMISSION_TEXT_MAX, info: t("submission.private") };
  return (
    <LongField {...own} value={answer.text} disabled={answer.waits} onChange={answer.setText} />
  );
}

function Fields({
  quest,
  step,
  wall,
  answer,
}: Readonly<{ quest: Quest; step: SubmissionStep; wall: boolean; answer: Answer }>) {
  const { t } = useI18n();
  const accepts = acceptsOf(quest);
  const { photo } = answer.photos;
  const label = t(fieldLabelKey(step));
  // Without a photo, a quest that takes both is answered in the text field, so the field carries the name.
  const written = accepts.text && photo === null;
  return (
    <>
      {accepts.photo ? (
        <PhotoPart label={written ? null : label} wall={wall} answer={answer} />
      ) : null}
      {written || photo !== null ? (
        <>
          <Words label={written ? label : null} answer={answer} />
          <SendButton
            refusal={{ refused: answer.refused, wait: null }}
            label={t("submission.send")}
            busy={answer.waits}
            disabled={!canSendPhoto(accepts, photo, answer.text)}
            onPress={answer.submit}
          />
        </>
      ) : null}
    </>
  );
}

/** Where an answer is written. The guidelines stand in its place until they are accepted, and what was written stays. */
function Box({
  step,
  wall,
  ...entry
}: EntryProps & Readonly<{ step: SubmissionStep; wall: boolean }>) {
  const { state, reload } = usePlayer();
  const [accepted, setAccepted] = useState(false);
  const answer = useAnswer(entry, wall);
  const { rules, submit } = answer;
  if (rules || !(accepted || guidelinesAccepted(state))) {
    return (
      <Guidelines
        again={rules}
        onAccepted={() => {
          setAccepted(true);
          void reload();
          // They had pressed Send already.
          if (rules) submit();
        }}
      />
    );
  }
  return <Fields quest={entry.quest} step={step} wall={wall} answer={answer} />;
}

function Answering({ mine, ...entry }: EntryProps & Readonly<{ mine: MySubmissions }>) {
  const { quest } = entry;
  const step = submissionStep(quest.id, mine.submissions);
  const writes = showsBox(quest.state, step);
  const sent = writes ? null : sentAnswer(quest.id, mine);
  const photos = photoChoicesFor(quest.id, mine);
  return (
    <>
      <Standing quest={quest} step={step} />
      {sent === null ? null : <SentAnswer key={sent.id} own={sent} />}
      {photos.map((choice) => (
        <PhotoSwitch
          key={choice.own.id}
          choice={choice}
          numbered={photos.length > 1}
          shown={choice.own === sent}
        />
      ))}
      {writes ? <Box {...entry} step={step} wall={mine.photoWall} /> : null}
    </>
  );
}

/** A quest answered with a text or a photo, which the event's team looks at (FR-204, FR-206, FR-409, FR-1709). */
export function SubmissionEntry(entry: EntryProps) {
  const { eventId } = useEvent();
  const read = useRead(
    async () => (await fetchMySubmissions(api.session, eventId)) ?? null,
    [eventId],
  );
  return (
    <Loaded read={read} size="section" rows={2}>
      {(mine) => <Answering {...entry} mine={mine} />}
    </Loaded>
  );
}

const s = StyleSheet.create({
  words: { gap: 6 },
  part: { gap: 8 },
  reason: { fontSize: 17, lineHeight: 26 },
});
