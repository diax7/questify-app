import { Platform, type ViewStyle } from "react-native";

/**
 * For the content of a page that scrolls down: what reaches over its side, such as the light of a lamp, ends there. A browser
 * would let the whole page be pushed that far to see it, and does so by itself to bring something into view.
 */
export const ENDS_AT_ITS_SIDES =
  Platform.OS === "web" ? ({ overflowX: "clip" } as unknown as ViewStyle) : undefined;
