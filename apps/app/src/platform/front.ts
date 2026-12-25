import { AppState } from "react-native";

/** Whether a person has the app in front of them. */
export const front = {
  here: (): boolean => AppState.currentState !== "background",
  /** Told each time the app comes to the front (true) or leaves it. */
  onChange(listener: (here: boolean) => void): () => void {
    const watcher = AppState.addEventListener("change", (state) => listener(state === "active"));
    return () => watcher.remove();
  },
} as const;
