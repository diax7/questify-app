import { EXPEDITION } from "@questify/shared";
import { Easing, Platform } from "react-native";

/** Phones move transforms and opacity on the UI thread; the browser build animates in JavaScript. */
export const nativeDriver = Platform.OS !== "web";

/** Every duration in the app, in milliseconds (ADR-844). A screen never writes its own number. */
export const beat = EXPEDITION.motion;

export const ease = {
  /** Things that arrive: fast, then gentle. */
  out: Easing.out(Easing.cubic),
  /** Things that fall or leave. */
  in: Easing.in(Easing.quad),
  /** Things that breathe. */
  inOut: Easing.inOut(Easing.quad),
  /** Things that land with a little weight. */
  settle: Easing.out(Easing.back(1.7)),
  even: Easing.linear,
} as const;
