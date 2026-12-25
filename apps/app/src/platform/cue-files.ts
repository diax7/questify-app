import type { Cue } from "#src/platform/sound.ts";

/** The file behind a cue, written by `scripts/app-sounds.mjs`. A phone gets a number here, a browser an address. */
export const cueFile = (cue: Cue): unknown =>
  ({
    tap: require("#assets/sounds/tap.wav"),
    turn: require("#assets/sounds/turn.wav"),
    win: require("#assets/sounds/win.wav"),
    coins: require("#assets/sounds/coins.wav"),
    light: require("#assets/sounds/light.wav"),
    level: require("#assets/sounds/level.wav"),
    pass: require("#assets/sounds/pass.wav"),
    warn: require("#assets/sounds/warn.wav"),
    error: require("#assets/sounds/error.wav"),
  })[cue];
