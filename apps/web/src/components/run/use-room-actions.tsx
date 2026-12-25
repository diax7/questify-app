"use client";

import { formatNumber, type Language, type MessageKey } from "@questify/shared";
import { useState } from "react";
import { FlashLaunchDialog } from "#src/components/FlashLaunchDialog.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { pollMinutesOf } from "#src/lib/polls.ts";
import { textFor, type QuestView } from "#src/lib/quests.ts";
import { takesAway, type SwitchAction, type TimedAction } from "#src/lib/room.ts";

type Asked = Exclude<TimedAction, "launch"> | SwitchAction;
type Question = Readonly<{
  title: MessageKey;
  body: MessageKey;
  label: MessageKey;
  says: MessageKey;
}>;

const QUESTION: Readonly<Record<Asked, Question>> = {
  end: {
    title: "quests.flash.endTitle",
    body: "quests.flash.endBody",
    label: "quests.flash.end",
    says: "liveOps.flashEnded",
  },
  send: {
    title: "quests.poll.sendTitle",
    body: "quests.poll.sendBody",
    label: "quests.poll.send",
    says: "liveOps.pollSent",
  },
  close: {
    title: "quests.poll.closeTitle",
    body: "quests.poll.closeBody",
    label: "quests.poll.close",
    says: "liveOps.pollClosed",
  },
  pause: {
    title: "control.pause.title",
    body: "control.pause.body",
    label: "control.pause.action",
    says: "liveOps.questPaused",
  },
  resume: {
    title: "control.resume.title",
    body: "control.resume.body",
    label: "control.resume.action",
    says: "liveOps.questResumed",
  },
  skip: {
    title: "control.skip.title",
    body: "control.skip.body",
    label: "control.skip.action",
    says: "liveOps.stepSkipped",
  },
  unskip: {
    title: "control.unskip.title",
    body: "control.unskip.body",
    label: "control.unskip.action",
    says: "liveOps.stepRestored",
  },
};

/** The word on the button or in the menu for each thing the room does with a quest. */
export const actionLabel = (action: TimedAction | SwitchAction): MessageKey =>
  action === "launch" ? "quests.flash.launch" : QUESTION[action].label;

/**
 * What a team does with a quest while people play (FR-1025, FR-1026, FR-1031, FR-1748): launching and ending a flash
 * quest, sending and closing a live poll, pausing and skipping all ask first and say what will happen; pinning does not,
 * and can be taken back from its message. `behind` counts, for each skipped step, who is past it without having done it.
 */
export function useRoomActions(
  language: Language,
  api: string,
  behind: Readonly<Record<string, number>>,
) {
  const t = useTranslator(language);
  const { busy, change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const [launching, setLaunching] = useState<QuestView | null>(null);
  const post = (quest: QuestView, action: string, payload: object, says: MessageKey) =>
    change({ method: "POST", path: `/quests/${quest.id}/${action}`, payload }, t(says));
  const act = (action: TimedAction | SwitchAction, quest: QuestView) => {
    if (action === "launch") {
      setLaunching(quest);
      return;
    }
    const { title, body, label, says } = QUESTION[action];
    ask({
      title: t(title, { title: textFor(quest.title, language) }),
      body: t(body, {
        count: formatNumber(behind[quest.id] ?? 0, language),
        minutes: formatNumber(pollMinutesOf(quest.config), language),
      }),
      confirmLabel: t(label),
      ...(takesAway(action) ? { tone: "danger" as const } : {}),
      run: () => post(quest, action, {}, says),
    });
  };
  /** Pins a quest as Up next, or takes the pin off with null; `before` is what stood there. */
  const pin = async (questId: string | null, before: string | null): Promise<void> => {
    await change(
      { method: "PUT", path: "/focus", payload: { questId } },
      t(questId === null ? "liveOps.unpinned" : "quests.pinned"),
      () => void pin(before, questId),
    );
  };
  const launch = async (quest: QuestView, minutes: number) => {
    await post(quest, "launch", { minutes }, "liveOps.launched");
    setLaunching(null);
  };
  const dialogs = (
    <>
      {launching === null ? null : (
        <FlashLaunchDialog
          language={language}
          busy={busy}
          cancel={() => setLaunching(null)}
          confirm={(minutes) => void launch(launching, minutes)}
        />
      )}
      {dialog}
    </>
  );
  return { busy, act, pin, dialogs };
}

export type RoomActions = ReturnType<typeof useRoomActions>;
