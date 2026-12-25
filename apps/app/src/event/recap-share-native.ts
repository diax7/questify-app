import { requireOptionalNativeModule } from "expo";
import { Share, TurboModuleRegistry } from "react-native";
import type * as ViewShot from "react-native-view-shot";
import type * as Sharing from "expo-sharing";
import type { ImageShareModules, RecapPicture, RecapShareDeps } from "#src/event/recap-share.ts";

/**
 * The real checks and loads behind the recap share (ADR-339, plan review MAJOR 1). The registered native names are
 * `ExpoSharing` (both platforms' `SharingModule`) and `RNViewShot` (`react-native-view-shot`'s TurboModule spec).
 * `requireOptionalNativeModule` and `TurboModuleRegistry.get` answer null for a module the build lacks, where a plain
 * import of either package would throw as it loads.
 */
const modulesPresent = (): boolean =>
  requireOptionalNativeModule("ExpoSharing") != null &&
  TurboModuleRegistry.get("RNViewShot") != null;

/** Requires both packages. Only `createRecapSharer` calls it, and only after `modulesPresent` returned true. */
function loadModules(): ImageShareModules {
  const viewShot = require("react-native-view-shot") as typeof ViewShot;
  const sharing = require("expo-sharing") as typeof Sharing;
  return {
    // It is laid out at the size it has in pixels, so no size is asked for: the two systems would each read it their own way.
    captureRef: ({ view }, options) => viewShot.captureRef(view, options),
    releaseCapture: viewShot.releaseCapture,
    shareAsync: sharing.shareAsync,
  };
}

/** A phone always has a share sheet (the text path is React Native's `Share`). */
export const recapWay = (): "share" | "save" | null => "share";

/** A phone captures the picture in the moment it is shared. */
export const prepareRecap = (_picture: RecapPicture): void => undefined;

export const recapShareDeps: RecapShareDeps = {
  modulesPresent,
  loadModules,
  shareText: (message) => Share.share({ message }),
};
