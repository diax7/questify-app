import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { api } from "#src/api/app-session.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { QrCode } from "#src/components/QrCode.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { TimeBar } from "#src/components/TimeBar.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { MEET_POLL, nextPoll, readPassState, showMeetPass } from "#src/event/meet.ts";
import type { Refused } from "#src/event/outcome-text.ts";
import { paidExtrasOf, type Quest } from "#src/event/quests-api.ts";
import { SendButton } from "#src/event/SendButton.tsx";
import { useSettling } from "#src/event/sending.ts";
import { useRefusal } from "#src/event/use-refusal.ts";
import { openProof } from "#src/event/Verification.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Bone } from "#src/motion/Skeleton.tsx";

type Shown = Readonly<{ code: string; shownAt: number }>;

type Meeting = Readonly<{ username: string; points: number }>;

type Told = Readonly<{ onMet: (who: Meeting) => void; onRefused: (answer: Refused) => void }>;

/** A code for one minute, then the next, for as long as it is shown; and word of whoever scanned it (ADR-209). */
function useMeetCode(questId: string, told: Told): Shown | null {
  const [shown, setShown] = useState<Shown | null>(null);
  const tell = useRef(told);
  tell.current = told;
  useEffect(() => {
    let here = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = async () => {
      const answer = await showMeetPass(api.session, questId);
      if (!here) return;
      if (answer.kind !== "pass") {
        tell.current.onRefused(answer);
        return;
      }
      const shownAt = Date.now();
      setShown({ code: answer.code, shownAt });
      const look = async () => {
        const state = await readPassState(api.session, answer.passId);
        if (!here) return;
        if (state.state === "used") {
          tell.current.onMet(state);
          return;
        }
        const wait = nextPoll(state, shownAt, Date.now());
        if (wait === null) void show();
        else timer = setTimeout(() => void look(), wait);
      };
      timer = setTimeout(() => void look(), MEET_POLL.everyMs);
    };
    void show();
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [questId]);
  return shown;
}

/** The player's code, large, on white, with the time until the next one. */
function CodeCard({
  questId,
  onClose,
  ...told
}: Told & Readonly<{ questId: string; onClose: () => void }>) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const shown = useMeetCode(questId, told);
  const met = useSettling();
  const size = Math.min(280, width - 104);
  const title = t("meet.codeTitle");
  return (
    <Card style={s.card}>
      <InfoTip info={t("meet.codeHelp")} subject={title}>
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
      </InfoTip>
      <View style={s.plate}>
        {shown === null ? (
          <Bone width={size} height={size} radius={8} />
        ) : (
          <QrCode text={shown.code} size={size} label={title} />
        )}
      </View>
      {shown === null ? null : (
        <TimeBar endsAt={shown.shownAt + MEET_POLL.codeMs} of={MEET_POLL.codeMs} />
      )}
      <Button kind="quiet" label={t("common.close")} busy={met} onPress={onClose} />
    </Card>
  );
}

/** How many people the player has met, of all that count and of today's. */
function Met({ quest }: Readonly<{ quest: Quest }>) {
  const { t, language } = useI18n();
  const number = (value: number) => formatNumber(value, language);
  const { done, repeatCap, meet } = quest;
  const progress = t("meet.progress", { done: number(done), cap: number(repeatCap) });
  return (
    <>
      <View style={s.line}>
        <AppText variant="label" style={s.words}>
          {progress}
        </AppText>
        {meet === null ? null : (
          <Tag
            icon="today-outline"
            label={t("meet.today", { count: number(meet.today), cap: number(meet.dailyCap) })}
          />
        )}
      </View>
      <Meter value={done} goal={repeatCap} label={progress} />
    </>
  );
}

/** Meeting other players (FR-212, FR-213): one shows a code, the other scans it, and both are paid. */
export function MeetEntry({ quest, onPaid, onRefused, onPlay }: EntryProps) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const [showing, setShowing] = useState(false);
  const { refuse, ...refusal } = useRefusal();
  const show = (on: boolean) => {
    setShowing(on);
    onPlay(on);
  };
  if (showing) {
    return (
      <CodeCard
        questId={quest.id}
        onClose={() => show(false)}
        // The code stays where it is until the seal takes its place.
        onMet={({ username, points }) => onPaid({ ...paidExtrasOf({}), points, met: { username } })}
        onRefused={(answer) => {
          show(false);
          refuse(answer);
          onRefused(answer);
        }}
      />
    );
  }
  return (
    <>
      <Met quest={quest} />
      {quest.state === "open" ? (
        <>
          <SendButton
            refusal={refusal}
            label={t("meet.show")}
            onPress={() => {
              refuse(null);
              show(true);
            }}
          />
          <Button
            kind="quiet"
            label={t("meet.scan")}
            onPress={() => openProof("scan", eventId, quest.id)}
          />
        </>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({
  card: { alignItems: "center", gap: 14 },
  plate: {
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: "#FFFFFF",
  },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  words: { flexGrow: 1 },
});
