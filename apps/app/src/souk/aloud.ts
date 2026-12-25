import { useEffect } from "react";
import { AccessibilityInfo } from "react-native";

/**
 * Reads news aloud that comes by itself, or takes the place of what a person has just pressed. A browser does so with an
 * alert; a phone has to be told.
 */
export function useAloud(words: string | null): void {
  useEffect(() => {
    if (words !== null) AccessibilityInfo.announceForAccessibility(words);
  }, [words]);
}
