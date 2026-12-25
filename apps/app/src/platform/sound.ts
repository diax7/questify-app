import { playTone } from "#src/platform/tone.ts";

/** What each sound says is written beside its notes in `scripts/app-sounds.mjs`. */
export const CUES = [
  "tap",
  "turn",
  "win",
  "coins",
  "light",
  "level",
  "pass",
  "warn",
  "error",
] as const;
export type Cue = (typeof CUES)[number];
type PreferenceStore = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
};
/** Where a switch is kept, how it stands before anyone touches it, and what turning it on sounds like. */
type Switch = Readonly<{ key: string; on: boolean; sample: Cue }>;
const EFFECTS: Switch = { key: "questify.effectSounds", on: false, sample: "turn" };
export function createSounds(
  play: (cue: Cue) => void | Promise<void>,
  { key, on, sample }: Switch = EFFECTS,
) {
  let enabled = on;
  let revision = 0;
  const listeners = new Set<() => void>();
  const publish = (value: boolean) => {
    enabled = value;
    for (const listener of listeners) listener();
  };
  const cue = (kind: Cue) => {
    if (!enabled) return;
    try {
      void Promise.resolve(play(kind)).catch(() => undefined);
    } catch {
      /* Feedback is optional even in older builds. */
    }
  };
  return {
    enabled: () => enabled,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async restore(store: PreferenceStore) {
      const before = revision;
      const value = await store.getItem(key).catch(() => null);
      if (before === revision) publish(value === null ? on : value === "1");
    },
    change(store: PreferenceStore, value: boolean) {
      revision++;
      publish(value);
      void store.setItem(key, value ? "1" : "0").catch(() => undefined);
      if (value) cue(sample);
    },
    cue,
  };
}

export const sounds = createSounds(playTone);
/** An operator's answer: the yes is short and high, so it is heard over a hall. */
export function resultTone(color: "green" | "orange" | "red"): Cue {
  return color === "green" ? "pass" : color === "orange" ? "warn" : "error";
}
