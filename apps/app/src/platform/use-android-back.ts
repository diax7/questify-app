import { useEffect } from "react";
import { BackHandler, Platform } from "react-native";

/**
 * What Android's Back does while the caller is on the screen; `onBack` says whether it took the press. Keep it steady with
 * `useCallback`. An iPhone has no such button, and react-native-web only logs that it is missing.
 */
export function useAndroidBack(onBack: () => boolean): void {
  useEffect(() => {
    if (Platform.OS !== "android") return undefined;
    const watcher = BackHandler.addEventListener("hardwareBackPress", onBack);
    return () => watcher.remove();
  }, [onBack]);
}
