import { createContext, useContext, useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { phoneSetting, type PhoneSetting } from "#src/motion/setting.ts";

const reduceMotion = phoneSetting(
  () => AccessibilityInfo.isReduceMotionEnabled(),
  (changed) => void AccessibilityInfo.addEventListener("reduceMotionChanged", changed),
);
const screenReader = phoneSetting(
  // A browser never says; React Native Web would answer yes for everybody.
  () =>
    Platform.OS === "web"
      ? new Promise<boolean>(() => undefined)
      : AccessibilityInfo.isScreenReaderEnabled(),
  (changed) => void AccessibilityInfo.addEventListener("screenReaderChanged", changed),
);

const useSetting = (setting: PhoneSetting) =>
  useSyncExternalStore(setting.subscribe, setting.value, setting.value);

/**
 * `true` around a celebration a person has tapped away: every moving part inside goes to its end at once, by the same rule
 * it has for Reduce Motion.
 */
export const StillContext = createContext(false);

/**
 * The phone's Reduce Motion setting (FR-408), followed as it changes; undefined until the phone has said. Nothing moves
 * while it is undefined, so a player who turned motion off never sees a first frame of it.
 */
export function useReduceMotion(): boolean | undefined {
  const setting = useSetting(reduceMotion);
  return useContext(StillContext) ? true : setting;
}

/** `false` around a tab while another one, or a page over it, is what the player looks at. */
export const InFrontContext = createContext(true);

/** Whether the page this stands on is in front: what goes on by itself, such as a light that breathes, rests until it is. */
export const useInFront = (): boolean => useContext(InFrontContext);

/** Whether a screen reader is running, followed as it changes; undefined until the phone has said, and in a browser. */
export function useScreenReader(): boolean | undefined {
  return useSetting(screenReader);
}
