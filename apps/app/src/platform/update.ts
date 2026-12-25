import Constants from "expo-constants";
import { Linking, Platform } from "react-native";
import type { Outdated } from "#src/api/outdated.ts";

/** Only a browser has an address to come back to (`update.web.ts`). */
export const addressNow = (): string | undefined => undefined;

/** A phone never updates by itself from here: the person goes to the store. */
export function updateAtOnce(_refusal: Outdated, _address: string | undefined): void {
  // Only the browser can (`update.web.ts`).
}

const ownPackage = (): string | null => Constants.expoConfig?.android?.package ?? null;

/** Every way to this app's page in its store, the best one first. */
export function waysToStore(
  { stores }: Outdated,
  os: string = Platform.OS,
  id: string | null = ownPackage(),
): readonly string[] {
  // Without a link from the server an iPhone app does not know its own number in the store; the store itself lists its updates.
  if (os !== "android") return [stores.ios ?? "https://apps.apple.com/"];
  const own =
    id === null
      ? []
      : [`market://details?id=${id}`, `https://play.google.com/store/apps/details?id=${id}`];
  return stores.android === null ? own : [stores.android, ...own];
}

/** Opens the app's page in its store. A phone without the Play Store gets the page in its browser. */
export async function openUpdate(refusal: Outdated, _address: string | undefined): Promise<void> {
  for (const way of waysToStore(refusal)) {
    try {
      await Linking.openURL(way);
      return;
    } catch {
      // Nothing on this phone opens that one: the next.
    }
  }
}
