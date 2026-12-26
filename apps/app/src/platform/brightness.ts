import {
  getBrightnessAsync,
  restoreSystemBrightnessAsync,
  setBrightnessAsync,
} from "expo-brightness";
import { Platform } from "react-native";

/**
 * The one door to `expo-brightness`. Only the app's own brightness is touched, never the phone's setting, so no permission
 * is asked for (`WRITE_SETTINGS` is taken out of the build, `store-build.test.ts`). The browser takes `brightness.web.ts`.
 */

/** Above this the screen is as bright as we made it; a person who made it darker meanwhile keeps that. */
const OURS = 0.98;

/** What an iPhone's screen had before: there the brightness is the screen's own and stays when the app is left. */
let before: number | null = null;

/** One step after the other: a page left at once is dark again only after it was made bright. */
let turn: Promise<void> = Promise.resolve();
const next = (step: () => Promise<void>): void => {
  // A phone that does not let us keeps its brightness: the code can be read all the same.
  turn = turn.then(step).catch(() => undefined);
};

/** As bright as the phone allows. */
export const brighten = (): void =>
  next(async () => {
    if (Platform.OS === "ios") before ??= await getBrightnessAsync();
    await setBrightnessAsync(1);
  });

/** As it was before `brighten`. */
export const restore = (): void =>
  next(async () => {
    // Android forgets what the app asked for, and follows the phone's own setting again.
    if (Platform.OS !== "ios") return restoreSystemBrightnessAsync();
    const own = before;
    before = null;
    if (own !== null && (await getBrightnessAsync()) >= OURS) await setBrightnessAsync(own);
  });
