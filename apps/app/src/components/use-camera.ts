import { useCameraPermissions } from "expo-camera";
import { useIsFocused } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Linking } from "react-native";
import { cameraState, type CameraState } from "#src/components/camera-state.ts";
import { platform } from "#src/platform/current.ts";

export type Camera = Readonly<{
  state: CameraState;
  /** The way on from a card: asks once more, opens the phone's settings, or starts the camera again. */
  act: () => void;
  /** The phone's question is open. */
  asking: boolean;
  /** How many times the person asked for the camera and was refused all the same. */
  noes: number;
  /** Whether the light is on; `undefined` where there is no light to turn on. */
  light: boolean | undefined;
  turnLight: () => void;
  /** For the camera itself, when it cannot start. */
  didNotStart: () => void;
}>;

const watchApp = (listener: () => void) => {
  const watcher = AppState.addEventListener("change", listener);
  return () => watcher.remove();
};
const appIsActive = () => AppState.currentState === "active";

/** The camera runs only while its screen is the one being looked at and the app is in front. */
function useInFront(): boolean {
  const focused = useIsFocused();
  const active = useSyncExternalStore(watchApp, appIsActive, appIsActive);
  return focused && active;
}

/** The permission. A phone that was never asked is asked at once; a no in the settings is read again on return. */
function usePermission(needed: boolean) {
  const [permission, request, read] = useCameraPermissions({ get: false });
  const [asked, setAsked] = useState(false);
  const [asking, setAsking] = useState(false);
  const [noes, setNoes] = useState(0);
  const opened = useRef(false);
  const granted = permission?.granted === true;
  const ask = async () => {
    opened.current = true;
    setAsking(true);
    const answer = await request().catch(() => undefined);
    setAsking(false);
    setAsked(true);
    return answer?.granted === true;
  };
  const askAgain = async () => {
    if (!(await ask())) setNoes((now) => now + 1);
  };
  const latest = useRef(ask);
  latest.current = ask;
  useEffect(() => {
    if (!needed || granted) return;
    let here = true;
    // A browser that cannot say what is allowed is simply asked.
    void read()
      .then(({ status }) => status === "undetermined")
      .catch(() => true)
      .then((unknown) => (here && unknown && !opened.current ? latest.current() : undefined));
    return () => {
      here = false;
    };
  }, [needed, granted, read]);
  return { permission, asked, asking, noes, askAgain };
}

/** A yes that ends when the screen is left. */
function useWhile(inFront: boolean) {
  const [value, setValue] = useState(false);
  if (!inFront && value) setValue(false);
  return [value, setValue] as const;
}

/** Everything a scanner needs to know about the camera. `on` is false while the screen has nothing to read. */
export function useCamera(on = true): Camera {
  const inFront = useInFront();
  const running = on && inFront;
  const { permission, asked, asking, noes, askAgain } = usePermission(running);
  // Leaving the screen turns the light off, and a camera that another app held gets a new chance on return.
  const [lit, setLit] = useWhile(inFront);
  const [broken, setBroken] = useWhile(inFront);
  const state = cameraState({ permission, asked, broken, running });
  const ways: Partial<Record<CameraState, () => void>> = {
    refused: () => void askAgain(),
    blocked: () => void Linking.openSettings().catch(() => undefined),
    broken: () => setBroken(false),
  };
  return {
    state,
    act: () => ways[state]?.(),
    asking,
    noes,
    light: state === "live" && platform !== "web" ? lit : undefined,
    turnLight: () => setLit((now) => !now),
    didNotStart: () => setBroken(true),
  };
}
