import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canTakePhoto, lostPhoto, photoFor, pickPhoto } from "#src/event/photo-picker.ts";
import { pickLine } from "#src/event/photos.ts";

/** The phone this test plays, with the native modules its build has. */
const phone = vi.hoisted(() => ({
  OS: "android",
  Version: 28 as number | string,
  modules: ["ExponentImagePicker", "ExpoImageManipulator"],
}));
vi.mock("react-native", () => ({ Platform: phone }));
vi.mock("expo", () => ({
  requireOptionalNativeModule: (name: string) => (phone.modules.includes(name) ? {} : null),
}));

/** The app loads both with `require`, which `vi.mock` does not reach: this puts modules of ours in their place. */
const load = createRequire(import.meta.url);
const PICKER = load.resolve("expo-image-picker");
const MAKER = load.resolve("expo-image-manipulator");
const put = (module: string, exports: unknown) => {
  load.cache[module] = { exports } as NodeJS.Module;
};

function phoneOpens(
  launch: () => Promise<unknown>,
  { granted = true, pending = null }: Readonly<{ granted?: boolean; pending?: unknown }> = {},
): void {
  put(PICKER, {
    UIImagePickerPreferredAssetRepresentationMode: {},
    requestCameraPermissionsAsync: async () => ({ granted }),
    launchCameraAsync: launch,
    launchImageLibraryAsync: launch,
    getPendingResultAsync: async () => pending,
  });
}

/** A phone that can make photos smaller, and what it was asked to make. */
function phoneMakes(save: (options: unknown) => Promise<{ uri: string }>) {
  const asked: unknown[] = [];
  put(MAKER, {
    SaveFormat: { JPEG: "jpeg" },
    ImageManipulator: {
      manipulate: (uri: string) => ({
        resize: (size: unknown) => {
          asked.push({ uri, size });
          return { renderAsync: async () => ({ saveAsync: save }) };
        },
      }),
    },
  });
  return asked;
}

const taken = (asset: object) => async () => ({ canceled: false, assets: [asset] });
const LARGE = { uri: "file:///large.png", width: 8064, height: 6048, mimeType: "image/png" };

/** The phone's store, as a map. */
function aStore() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: async (key: string) => kept.get(key) ?? null,
    setItem: async (key: string, value: string) => void kept.set(key, value),
  };
}

describe("taking a photo", () => {
  beforeEach(() => {
    phone.modules = ["ExponentImagePicker", "ExpoImageManipulator"];
  });
  afterEach(() => {
    delete load.cache[PICKER];
    delete load.cache[MAKER];
  });

  it.each([
    ["android", 28, false],
    ["android", 29, true],
    ["ios", "16.4", true],
  ])("on %s %s is offered: %s", (OS, Version, offered) => {
    Object.assign(phone, { OS, Version });
    expect(canTakePhoto()).toBe(offered);
  });

  it.each(["camera", "library"] as const)(
    "says so when the %s does not open, instead of doing nothing",
    async (source) => {
      phoneOpens(() => Promise.reject(new Error("no app for it")));
      const answer = await pickPhoto(source);
      expect(answer).toEqual({ kind: "failed" });
      expect(pickLine(answer)).toBe("moment.photoFailed");
    },
  );

  it("still hands over the photo, and still says when the camera is not allowed", async () => {
    phoneOpens(taken({ uri: "file:///1.jpg" }));
    expect(await pickPhoto("camera")).toEqual({
      kind: "picked",
      photo: { uri: "file:///1.jpg", type: "image/jpeg", file: null },
    });
    phoneOpens(async () => ({ canceled: true, assets: null }), { granted: false });
    expect(await pickPhoto("camera")).toEqual({ kind: "denied" });
  });

  it("makes a large photo smaller before it is sent, and a JPEG of it", async () => {
    phoneOpens(taken(LARGE));
    const asked = phoneMakes(async () => ({ uri: "file:///small.jpg" }));
    expect(await pickPhoto("library")).toEqual({
      kind: "picked",
      photo: { uri: "file:///small.jpg", type: "image/jpeg", file: null },
    });
    expect(asked).toEqual([{ uri: LARGE.uri, size: { width: 2048, height: 1536 } }]);
  });

  it("sends it as it is when the phone cannot make it smaller, or the build is an older one", async () => {
    const whole = { kind: "picked", photo: { uri: LARGE.uri, type: "image/png", file: null } };
    phoneOpens(taken(LARGE));
    phoneMakes(() => Promise.reject(new Error("no room")));
    expect(await pickPhoto("library")).toEqual(whole);
    phone.modules = ["ExponentImagePicker"];
    expect(await pickPhoto("library")).toEqual(whole);
  });
});

/** Android may close the app while its camera is open; the photo waits for the app's next start. */
describe("a photo that was lost behind the camera", () => {
  const LOST = { canceled: false, assets: [{ uri: "file:///lost.jpg" }] };

  beforeEach(() => {
    Object.assign(phone, { OS: "android", Version: 34, modules: ["ExponentImagePicker"] });
  });
  afterEach(() => {
    delete load.cache[PICKER];
  });

  it("comes back once, and only where it was taken", async () => {
    const store = aStore();
    phoneOpens(taken({}), { pending: LOST });
    await photoFor(store, "quest-1");
    expect(await lostPhoto(store, "quest-2")).toBeNull();
    expect(await lostPhoto(store, "quest-1")).toEqual({
      uri: "file:///lost.jpg",
      type: "image/jpeg",
      file: null,
    });
    expect(await lostPhoto(store, "quest-1")).toBeNull();
  });

  it("is nothing once the camera has answered, or when the camera failed", async () => {
    const store = aStore();
    phoneOpens(taken({}), { pending: LOST });
    await photoFor(store, "quest-1");
    await photoFor(store, null);
    expect(await lostPhoto(store, "quest-1")).toBeNull();
    await photoFor(store, "quest-1");
    phoneOpens(taken({}), { pending: { code: "E_FAILED", message: "no photo" } });
    expect(await lostPhoto(store, "quest-1")).toBeNull();
  });

  it("never happens on an iPhone, which keeps the app", async () => {
    Object.assign(phone, { OS: "ios", Version: "18.0" });
    const store = aStore();
    phoneOpens(taken({}), { pending: LOST });
    await photoFor(store, "quest-1");
    expect(store.kept.size).toBe(0);
    expect(await lostPhoto(store, "quest-1")).toBeNull();
  });
});
