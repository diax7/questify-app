import type { ViewStyle } from "react-native";
import type { Direction } from "#src/i18n/Directed.tsx";
import type { PlatformName } from "#src/platform/capabilities.ts";

/** Every bar of the app reads from the right in Arabic (ADR-884). Scan stays in the middle. */
export const dockDirection = (rtl: boolean): Direction => (rtl ? "rtl" : "ltr");

/** Room under the bar for the phone's home indicator. */
export function dockStyle(platform: PlatformName, bottom: number): ViewStyle {
  return {
    paddingBottom:
      platform === "web"
        ? ("calc(4px + env(safe-area-inset-bottom, 0px))" as unknown as number)
        : Math.max(4, bottom),
  };
}

/** What the bar is: a list of tabs on a phone; in the browser its destinations are links in a navigation. */
export const dockRole = (platform: PlatformName) =>
  platform === "web"
    ? ({ role: "navigation" } as const)
    : ({ accessibilityRole: "tablist" } as const);

/** Screen destinations are independent actions on web. Only the current destination announces its state. */
export function dockSelection(platform: PlatformName, active: boolean) {
  if (platform === "web") return active ? { "aria-current": "page" as const } : {};
  return { accessibilityState: { selected: active } };
}
