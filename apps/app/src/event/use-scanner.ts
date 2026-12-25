import { router } from "expo-router";
import { useEffect, useReducer, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { scanReading } from "#src/event/location.ts";
import { useLocationReader } from "#src/event/LocationEntry.tsx";
import { questsOf } from "#src/event/quest-list.ts";
import { fetchQuests } from "#src/event/quests-api.ts";
import {
  answerQuestId,
  feelOf,
  kindOf,
  scanDecision,
  scanStep,
  stillHeld,
  type Held,
  type ReadCode,
} from "#src/event/scan-flow.ts";
import { sendCode } from "#src/event/scan-send.ts";
import {
  OPEN_GATE,
  cameraOrigin,
  passes,
  questCodeOrigin,
  type ScanGate,
} from "#src/event/scan.ts";
import { useSending } from "#src/event/sending.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import type { TapRead } from "#src/nfc/NfcTap.tsx";
import { tagTokenOf } from "#src/nfc/tag.ts";
import { useHere } from "#src/operator/use-every.ts";
import { browser } from "#src/platform/browser.ts";
import { platform } from "#src/platform/current.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { sounds } from "#src/platform/sound.ts";
import { useAward } from "#src/seal/use-award.ts";

/** The one extra web origin this build reads quest codes from (a staging demo, or development). */
const EXTRA_ORIGIN = questCodeOrigin(process.env["EXPO_PUBLIC_QUEST_CODE_ORIGIN"], __DEV__);
const SCANNER_ORIGIN = cameraOrigin(
  EXTRA_ORIGIN,
  platform === "web" ? browser().location?.origin : undefined,
);

/** Haptics never block a scan: a phone without them simply stays still. */
const buzz = (type: Haptics.NotificationFeedbackType) =>
  void Haptics.notificationAsync(type).catch(() => undefined);

const BUZZ = {
  good: { sound: "turn", type: Haptics.NotificationFeedbackType.Success },
  bad: { sound: "warn", type: Haptics.NotificationFeedbackType.Error },
} as const;

/** The camera's side of a scan: which of the codes it sees many times a second is one to act on. */
function useSight() {
  const gate = useRef<ScanGate>(OPEN_GATE);
  const seen = useRef("");
  const held = useRef<Held | null>(null);
  return {
    /** Whether this is something new; from then on nothing is, until it is `ignored` or the player aims again. */
    isNew: (data: string): boolean => {
      const now = Date.now();
      if (stillHeld(held.current, data, now)) {
        held.current = { data, at: now };
        return false;
      }
      if (!passes(gate.current, data)) return false;
      gate.current = { busy: true, ignored: null };
      held.current = null;
      seen.current = data;
      return true;
    },
    /** It is not ours: that is said once, and the camera looks on. */
    ignore: (data: string) => {
      gate.current = { busy: false, ignored: data };
    },
    /** The player aims again, most likely still in front of the code that was just answered. */
    again: () => {
      gate.current = OPEN_GATE;
      held.current = { data: seen.current, at: Date.now() };
    },
  };
}

/**
 * The scanner (FR-201, FR-303, FR-406, FR-621): one code at a time, read by the camera or from a tag, then what the
 * server says about it. It shows only what the server confirmed; the app itself reads no more than the quest's id.
 */
export function useScanner(eventId: string, openedFor: string | undefined) {
  const { t } = useI18n();
  const { scanPositions } = useEvent();
  const reader = useLocationReader();
  const { send } = useSending();
  const sight = useSight();
  const [step, dispatch] = useReducer(scanStep, { kind: "aiming" });
  /** The kind of quest the code in hand is for. */
  const type = "code" in step ? kindOf(step.code, questsOf(eventId)) : undefined;
  const { taken, picture, take } = useAward(eventId, type);
  const [notice, setNotice] = useState<string | null>(null);
  const here = useHere();

  // The list names the quest of a code. The player still aims while it is read, if no other screen has.
  useEffect(() => {
    if (questsOf(eventId) === null) void fetchQuests(api.session, eventId);
  }, [eventId]);

  const check = async (code: ReadCode) => {
    const answer = await send(code.token, async (key) =>
      sendCode(
        api.session,
        platform,
        code,
        key,
        await scanReading(reader ?? null, scanPositions, Date.now),
      ),
    );
    if (answer === null) return;
    // A win is kept also when the player has gone on by then; everything else ends with the scanner.
    if (answer.kind === "completed") take({ questId: answerQuestId(answer, code.id), answer });
    if (!here.current) return;
    if (answer.kind === "signed_out") {
      router.replace("/home");
      return;
    }
    dispatch({ type: "answered", answer });
    const feel = feelOf(answer);
    if (feel === null) return;
    sounds.cue(BUZZ[feel].sound);
    buzz(BUZZ[feel].type);
  };

  const begin = (code: ReadCode) => {
    setNotice(null);
    sounds.cue("tap");
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    dispatch({ type: "read", code });
    void check(code);
  };

  const notOurs = (data: string, words: string) => {
    sight.ignore(data);
    setNotice(words);
    buzz(Haptics.NotificationFeedbackType.Warning);
  };

  return {
    step,
    type,
    taken,
    picture,
    notice,
    /** Every code the camera sees. */
    read: (data: string) => {
      if (!sight.isNew(data)) return;
      const decision = scanDecision(data, SCANNER_ORIGIN);
      switch (decision.kind) {
        case "other":
          notOurs(data, t("scanner.notQuestify"));
          return;
        case "invite":
          // A personal operator code (T-204) opens its confirm screen.
          router.replace(`/operator-invite/${decision.token}`);
          return;
        case "join":
          router.replace({ pathname: "/join/[code]", params: { code: decision.code, via: "qr" } });
          return;
        case "read":
          begin({ id: decision.id, token: decision.token });
      }
    },
    /** A tag that was held to the phone: only a Questify tag's own address counts, never a typed or shared link. */
    tap: ({ url, uid }: TapRead) => {
      const data = url ?? "";
      if (!sight.isNew(data)) return;
      const token = tagTokenOf(url, EXTRA_ORIGIN);
      if (token === null) notOurs(data, t("scanner.nfc.notQuestify"));
      else begin({ id: openedFor ?? "", token, tag: { uid } });
    },
    /** Asks once more about a code whose answer was lost, with the same key. */
    retry: () => {
      if (step.kind !== "lost") return Promise.resolve();
      dispatch({ type: "retry" });
      return check(step.code);
    },
    again: () => {
      sight.again();
      setNotice(null);
      dispatch({ type: "again" });
    },
  };
}

export type Scanner = ReturnType<typeof useScanner>;
