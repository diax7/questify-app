import { beforeEach, describe, expect, it, vi } from "vitest";

/** The phone this test plays: its system, and whether its build has the location module. */
const phone = { os: "ios", module: null as object | null };
const loaded = vi.fn();
/** How the library is asked for the place the phone is at now. */
const asked = vi.fn();
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return phone.os;
    },
  },
}));
vi.mock("expo", () => ({ requireOptionalNativeModule: () => phone.module }));
vi.mock("expo-location", () => {
  loaded();
  return {
    Accuracy: { High: 4 },
    getForegroundPermissionsAsync: async () => ({ status: "granted" }),
    getCurrentPositionAsync: asked,
  };
});

const read = async () => (await import("#src/event/location.ts")).nativeReader();

describe("nativeReader, also in a build without location (ADR-856)", () => {
  beforeEach(() => {
    vi.resetModules();
    loaded.mockClear();
  });

  it.each(["ios", "android"])(
    "never loads the package on %s: loading it closes the app",
    async (os) => {
      Object.assign(phone, { os, module: null });
      expect(await read()).toBeNull();
      expect(loaded).not.toHaveBeenCalled();
    },
  );

  it("reads as before once the build has it, and in a browser, which needs no module", async () => {
    Object.assign(phone, { os: "ios", module: {} });
    expect(await (await read())?.permission()).toBe("granted");
    Object.assign(phone, { os: "web", module: null });
    expect(await (await read())?.permission()).toBe("granted");
  });

  it("asks a browser for a new position each time, or whoever was too far away once would stay there", async () => {
    Object.assign(phone, { os: "web", module: null });
    await (await read())?.current();
    expect(asked).toHaveBeenLastCalledWith({ accuracy: 4, maximumAge: 0 });
    // A phone's own service always reads a new one, and knows no such option.
    Object.assign(phone, { os: "ios", module: {} });
    await (await read())?.current();
    expect(asked).toHaveBeenLastCalledWith({ accuracy: 4 });
  });
});
