import { createTone, type Audio } from "#src/platform/tone-player.ts";

/** Older development clients can still play silently. */
function audioOfPhone(): Audio | undefined {
  const { requireOptionalNativeModule } = require("expo") as typeof import("expo");
  if (!requireOptionalNativeModule("ExpoAudio")) return undefined;
  return require("expo-audio") as typeof import("expo-audio");
}

export const { playAnswer, playTone, workAloud } = createTone(audioOfPhone);
