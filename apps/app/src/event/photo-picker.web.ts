import * as ImagePicker from "expo-image-picker";
import {
  PHOTO_QUALITY,
  photoTypeOf,
  sendSize,
  type PickAnswer,
  type PickedPhoto,
} from "#src/event/photos.ts";

/**
 * The web build's photo picker (T-301b, `/play`): the browser's own file input through `expo-image-picker`'s web
 * module, which needs no native code. The camera opens the device camera where the browser offers it.
 */
export const photoPickerPresent = (): boolean => true;
export const canTakePhoto = (): boolean => true;

const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: PHOTO_QUALITY };

/** The little of a browser this needs, typed here because the app compiles without the DOM library. */
type Picture = { src: string; decode: () => Promise<void> };
type Canvas = {
  width: number;
  height: number;
  getContext: (kind: "2d") => {
    drawImage: (picture: Picture, x: number, y: number, width: number, height: number) => void;
  } | null;
  toBlob: (done: (blob: Blob | null) => void, type: string, quality: number) => void;
};
type Browser = Readonly<{
  document: Readonly<{ createElement: (kind: "canvas") => Canvas }>;
  Image: new () => Picture;
}>;

/** Draws a photo at its smaller size at once: a canvas of a whole photo is too large for Safari on an iPhone. */
async function drawn(uri: string, width: number, height: number): Promise<Blob | null> {
  const browser = globalThis as unknown as Browser;
  const picture = new browser.Image();
  picture.src = uri;
  await picture.decode();
  const canvas = Object.assign(browser.document.createElement("canvas"), { width, height });
  canvas.getContext("2d")?.drawImage(picture, 0, 0, width, height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY));
}

/** The photo as it is sent: a large one made smaller first, or as it is when this browser cannot. */
async function toSend(uri: string, whole: PickedPhoto, size: ReturnType<typeof sendSize>) {
  const file = size === null ? null : await drawn(uri, size.width, size.height).catch(() => null);
  return file === null ? whole : ({ uri, type: "image/jpeg", file } as const);
}

export async function pickPhoto(source: "camera" | "library"): Promise<PickAnswer> {
  const launch =
    source === "camera" ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  // The browser could not read the file it was given.
  const result = await launch(OPTIONS).catch(() => null);
  if (result === null) return { kind: "failed" };
  const asset = result.canceled ? undefined : result.assets[0];
  if (asset === undefined) return { kind: "cancelled" };
  const type = photoTypeOf(asset.mimeType);
  if (type === undefined || asset.file === undefined) return { kind: "unsupported" };
  const whole = { uri: asset.uri, type, file: asset.file };
  return { kind: "picked", photo: await toSend(asset.uri, whole, sendSize(asset)) };
}

/** A browser never closes the page behind its camera, so no photo is lost there. */
export const photoFor = async (): Promise<void> => undefined;
export const lostPhoto = async (): Promise<PickedPhoto | null> => null;
