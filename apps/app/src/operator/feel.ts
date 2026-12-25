import { Vibration } from "react-native";
import { keyValueStore } from "#src/api/app-session.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { createSounds, resultTone, type Cue } from "#src/platform/sound.ts";
import { playAnswer, workAloud } from "#src/platform/tone.ts";

/** What an operator is told without looking: a code was read, one of the three answers, or no answer at all. */
export type Feeling = "read" | "green" | "orange" | "red" | "lost";

/** The phone's own buzzes are short: a long one says that the server never answered. */
const LONG_BUZZ_MS = 600;

type Phone = Readonly<{
  cue: (cue: Cue) => void;
  tap: () => Promise<unknown>;
  notify: (type: Haptics.NotificationFeedbackType) => Promise<unknown>;
  buzz: (ms: number) => void;
}>;

/** A phone that cannot buzz is no reason to fail. */
const quietly = (felt: Promise<unknown>) => void felt.catch(() => undefined);

/** Each answer has a tone and a buzz (R27). The buzz has no switch: a hall is louder than any phone (R15). */
export function createFeel({ cue, tap, notify, buzz }: Phone) {
  const buzzOf = {
    green: Haptics.NotificationFeedbackType.Success,
    orange: Haptics.NotificationFeedbackType.Warning,
    red: Haptics.NotificationFeedbackType.Error,
  } as const;
  return (feeling: Feeling) => {
    if (feeling === "read") return quietly(tap());
    cue(resultTone(feeling === "lost" ? "red" : feeling));
    if (feeling === "lost") return buzz(LONG_BUZZ_MS);
    quietly(notify(buzzOf[feeling]));
  };
}

/** The operator's own sound switch: on from the start, apart from the player's (R15). Turned on, it rings as a counted scan. */
export const operatorSounds = createSounds(playAnswer, {
  key: "questify.operatorSounds",
  on: true,
  sample: "pass",
});

export const feel = createFeel({
  cue: operatorSounds.cue,
  tap: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  notify: Haptics.notificationAsync,
  buzz: (ms) => Vibration.vibrate(ms),
});

const ANSWERS = [resultTone("green"), resultTone("orange"), resultTone("red")] as const;

/** Operator mode is the screen looked at. The answer undoes it: the phone then plays by the player's rule again. */
export function startWork(): () => void {
  void operatorSounds.restore(keyValueStore);
  void workAloud(true, ANSWERS).catch(() => undefined);
  return () => void workAloud(false, ANSWERS).catch(() => undefined);
}
