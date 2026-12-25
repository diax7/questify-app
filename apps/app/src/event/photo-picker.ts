import { requireOptionalNativeModule } from "expo";
import type * as ImageManipulator from "expo-image-manipulator";
import type * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import type { KeyValueStore } from "#src/config/remote.ts";
import {
  PHOTO_QUALITY,
  photoTypeOf,
  sendSize,
  type PhotoType,
  type PickAnswer,
  type PickedPhoto,
} from "#src/event/photos.ts";

/**
 * The camera and the system photo picker for photo quests and help requests (T-301b), through `expo-image-picker`. Its
 * native module (`ExponentImagePicker`) is looked up with `requireOptionalNativeModule`, which answers null in a build
 * that lacks it (an update reaching an older binary), where a plain import would throw as the screen loads (ADR-339).
 * The picker is the system's own: it needs no photo-library permission (READ_MEDIA_* stay blocked); the camera asks for
 * the camera permission the QR scan already uses.
 */
export const photoPickerPresent = (): boolean =>
  requireOptionalNativeModule("ExponentImagePicker") != null;

const pickerOf = () => require("expo-image-picker") as typeof ImagePicker;

/**
 * Whether a photo can be taken here. Below Android 10 the picker's camera also wants the storage permission, which the app
 * does not hold (`docs/store/README.md`, section 4): there the player takes it with the phone's own camera and chooses it.
 */
export const canTakePhoto = (): boolean =>
  Platform.OS !== "android" || Number(Platform.Version) >= 29;

/** iOS hands over a JPEG, never HEIC (plan section 10, item 7). */
const optionsOf = (picker: typeof ImagePicker): ImagePicker.ImagePickerOptions => ({
  mediaTypes: ["images"],
  quality: PHOTO_QUALITY,
  exif: false,
  allowsEditing: false,
  preferredAssetRepresentationMode: picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
});

/** The photo as it is sent: a large one made smaller first, or as it is when this phone or an older build cannot. */
async function toSend(asset: ImagePicker.ImagePickerAsset, type: PhotoType): Promise<PickedPhoto> {
  const whole = { uri: asset.uri, type, file: null };
  const size = sendSize(asset);
  if (size === null || requireOptionalNativeModule("ExpoImageManipulator") == null) return whole;
  try {
    const { ImageManipulator: maker, SaveFormat } =
      require("expo-image-manipulator") as typeof ImageManipulator;
    const image = await maker.manipulate(asset.uri).resize(size).renderAsync();
    const { uri } = await image.saveAsync({ format: SaveFormat.JPEG, compress: PHOTO_QUALITY });
    return { uri, type: "image/jpeg", file: null };
  } catch {
    return whole;
  }
}

/** What the camera or the picker answered, as the sheet reads it; a JPEG when the asset names no type. */
async function answerOf(result: ImagePicker.ImagePickerResult): Promise<PickAnswer> {
  const asset = result.canceled ? undefined : result.assets[0];
  if (asset === undefined) return { kind: "cancelled" };
  const type = photoTypeOf(asset.mimeType ?? "image/jpeg");
  return type === undefined
    ? { kind: "unsupported" }
    : { kind: "picked", photo: await toSend(asset, type) };
}

async function open(picker: typeof ImagePicker, source: "camera" | "library"): Promise<PickAnswer> {
  if (source === "library")
    return answerOf(await picker.launchImageLibraryAsync(optionsOf(picker)));
  const permission = await picker.requestCameraPermissionsAsync();
  return permission.granted
    ? answerOf(await picker.launchCameraAsync(optionsOf(picker)))
    : { kind: "denied" };
}

/** Takes a photo with the camera, or picks one from the system picker. */
export async function pickPhoto(source: "camera" | "library"): Promise<PickAnswer> {
  if (!photoPickerPresent()) return { kind: "unavailable" };
  try {
    return await open(pickerOf(), source);
  } catch {
    // The phone has no app for it, or it did not open, or the photo could not be read.
    return { kind: "failed" };
  }
}

/** What the photo is for that a person is taking now, until it is there. */
const PLACE = "questify.photo.for";

/**
 * Android may close the app behind the camera, and the photo with it. `place` is what it is for: noted before the camera
 * opens and taken back once it has answered, so a photo that was lost comes back only where it was taken.
 */
export async function photoFor(store: KeyValueStore, place: string | null): Promise<void> {
  if (Platform.OS === "android") await store.setItem(PLACE, place ?? "").catch(() => undefined);
}

/** The photo that was lost for this place when Android closed the app, or null. */
export async function lostPhoto(store: KeyValueStore, place: string): Promise<PickedPhoto | null> {
  if (Platform.OS !== "android" || !photoPickerPresent()) return null;
  try {
    if ((await store.getItem(PLACE)) !== place) return null;
    await photoFor(store, null);
    const result = await pickerOf().getPendingResultAsync();
    if (result === null || !("canceled" in result)) return null;
    const answer = await answerOf(result);
    return answer.kind === "picked" ? answer.photo : null;
  } catch {
    return null;
  }
}
