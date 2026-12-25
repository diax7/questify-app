import { AccessibilityInfo, Platform, type View } from "react-native";

/** The little of a browser's element this needs, typed here because the app compiles without the DOM library. */
type Element = Readonly<{
  focus: (options: Readonly<{ preventScroll: boolean }>) => void;
  style: { outline: string };
}>;

/**
 * Moves a screen reader to a part of the page, which then reads its label: for a page whose content changed in place. In
 * a browser the part needs `tabIndex={-1}`.
 */
export function lookAt(part: View | null): void {
  if (part === null) return;
  if (Platform.OS !== "web") {
    AccessibilityInfo.sendAccessibilityEvent(part, "focus");
    return;
  }
  const element = part as unknown as Element;
  // It is there to be read, not to be pressed: a browser draws no ring around it.
  element.style.outline = "none";
  element.focus({ preventScroll: true });
}
