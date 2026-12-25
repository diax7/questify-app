import { cueFile } from "#src/platform/cue-files.ts";
import type { Cue } from "#src/platform/sound.ts";
import type { AudioMode, AudioPlayer } from "expo-audio";

/** The two things of `expo-audio` this file uses. */
export type Audio = Readonly<{
  setAudioModeAsync: (mode: Partial<AudioMode>) => Promise<void>;
  createAudioPlayer: (file: number) => Pick<AudioPlayer, "play" | "seekTo">;
}>;

/** No session or player exists before the first sound is due, or an operator starts work. */
export function createTone(find: () => Audio | undefined) {
  let ready: Promise<void> | undefined;
  /** An operator is at work (ruling R15). */
  let atWork = false;
  /** One player for each sound, kept after its first use: a second seal rings at the moment it lands, not a beat later. */
  const players = new Map<Cue, ReturnType<Audio["createAudioPlayer"]>>();

  const setMode = async (audio: Audio) => {
    ready ??= audio.setAudioModeAsync({
      playsInSilentMode: atWork,
      allowsRecording: false,
      interruptionMode: "mixWithOthers",
      shouldPlayInBackground: false,
    });
    try {
      await ready;
    } catch (error) {
      ready = undefined;
      throw error;
    }
  };

  const make = (audio: Audio, cue: Cue) => {
    const player = audio.createAudioPlayer(cueFile(cue) as number);
    players.set(cue, player);
    return player;
  };

  /** The sound of an operator's answer. */
  const playAnswer = async (cue: Cue) => {
    const audio = find();
    if (audio === undefined) return;
    await setMode(audio);
    const kept = players.get(cue);
    // A sound that has ended stays at its end, and one that still plays starts again.
    if (kept) await kept.seekTo(0);
    (kept ?? make(audio, cue)).play();
  };

  /** The app's own small sounds. They rest while an operator works: there, a sound is an answer and nothing else. */
  const playTone = async (cue: Cue) => {
    if (!atWork) await playAnswer(cue);
  };

  /** While an operator works, answers ring on a silent phone too. Their players are made ahead: the first one is on time. */
  const workAloud = async (on: boolean, answers: readonly Cue[]) => {
    if (on === atWork) return;
    atWork = on;
    ready = undefined;
    const audio = find();
    if (audio === undefined) return;
    await setMode(audio);
    if (on) for (const cue of answers) if (!players.has(cue)) make(audio, cue);
  };

  return { playAnswer, playTone, workAloud };
}
