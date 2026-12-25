import { describe, expect, it, vi } from "vitest";
import {
  createRecapSharer,
  type ImageShareModules,
  type RecapPicture,
  type RecapShareDeps,
} from "#src/event/recap-share.ts";

const TEXTS = { message: "My story from Najd Meetup", dialogTitle: "Share your story" };
const PICTURE: RecapPicture = {
  view: { current: null },
  parts: [],
  fonts: { heading: "Heading", label: "Label", body: "Body" },
};

function fakes(present: boolean) {
  const order: string[] = [];
  let captures = 0;
  const modules: ImageShareModules = {
    captureRef: vi.fn(async () => {
      captures += 1;
      order.push(`capture ${captures}`);
      return `file:///cache/recap-${captures}.png`;
    }),
    releaseCapture: vi.fn((uri: string) => {
      order.push(`release ${uri}`);
    }),
    shareAsync: vi.fn(async (uri: string) => {
      order.push(`share ${uri}`);
    }),
  };
  const deps = {
    modulesPresent: vi.fn(() => present),
    loadModules: vi.fn(() => modules),
    shareText: vi.fn(async () => ({ action: "sharedAction" })),
  } satisfies RecapShareDeps;
  return { deps, modules, order };
}

describe("the recap share without the native modules", () => {
  it("shares the fixed text line and never loads either package", async () => {
    const { deps, modules } = fakes(false);
    const sharer = createRecapSharer(deps);
    expect(await sharer.share(PICTURE, TEXTS)).toBe("text");
    expect(deps.shareText).toHaveBeenCalledExactlyOnceWith("My story from Najd Meetup");
    expect(deps.loadModules).not.toHaveBeenCalled();
    expect(modules.captureRef).not.toHaveBeenCalled();
    expect(modules.shareAsync).not.toHaveBeenCalled();
  });

  it("checks again on each share, so a build that gains the modules is not stuck on text", async () => {
    const { deps } = fakes(false);
    const sharer = createRecapSharer(deps);
    await sharer.share(PICTURE, TEXTS);
    await sharer.share(PICTURE, TEXTS);
    expect(deps.modulesPresent).toHaveBeenCalledTimes(2);
    expect(deps.shareText).toHaveBeenCalledTimes(2);
  });

  it("falls back to the text line when the packages are there but fail to load", async () => {
    const { deps } = fakes(true);
    deps.loadModules.mockImplementation(() => {
      throw new Error("Cannot find native module 'RNViewShot'");
    });
    expect(await createRecapSharer(deps).share(PICTURE, TEXTS)).toBe("text");
    expect(deps.shareText).toHaveBeenCalledOnce();
  });

  it("has nothing to release", () => {
    const { deps, modules } = fakes(false);
    const sharer = createRecapSharer(deps);
    sharer.release();
    expect(modules.releaseCapture).not.toHaveBeenCalled();
  });

  it("surfaces a failed text share", async () => {
    const { deps } = fakes(false);
    deps.shareText.mockRejectedValue(new Error("no share sheet"));
    await expect(createRecapSharer(deps).share(PICTURE, TEXTS)).rejects.toThrow("no share sheet");
  });
});

describe("the recap share as an image", () => {
  it("makes the picture as a PNG file and opens the share sheet with the image alone", async () => {
    const { deps, modules } = fakes(true);
    expect(await createRecapSharer(deps).share(PICTURE, TEXTS)).toBe("image");
    expect(modules.captureRef).toHaveBeenCalledExactlyOnceWith(PICTURE, {
      format: "png",
      quality: 1,
      result: "tmpfile",
    });
    expect(modules.shareAsync).toHaveBeenCalledExactlyOnceWith("file:///cache/recap-1.png", {
      mimeType: "image/png",
      UTI: "public.png",
      dialogTitle: "Share your story",
    });
    expect(deps.shareText).not.toHaveBeenCalled();
  });

  it("sends no message, link or tracking with the image", async () => {
    const { deps, modules } = fakes(true);
    await createRecapSharer(deps).share(PICTURE, TEXTS);
    const options = vi.mocked(modules.shareAsync).mock.calls[0]?.[1];
    expect(Object.keys(options ?? {}).sort()).toEqual(["UTI", "dialogTitle", "mimeType"]);
    expect(JSON.stringify(vi.mocked(modules.shareAsync).mock.calls)).not.toMatch(
      /http|utm|story from/i,
    );
  });

  it("keeps the capture after the sheet returns, because the other app may still be reading it", async () => {
    const { deps, modules } = fakes(true);
    await createRecapSharer(deps).share(PICTURE, TEXTS);
    expect(modules.releaseCapture).not.toHaveBeenCalled();
  });

  it("opens nothing for a player who left while the picture was made, and leaves no file behind", async () => {
    const { deps, modules, order } = fakes(true);
    let made: ((uri: string) => void) | undefined;
    vi.mocked(modules.captureRef).mockReturnValueOnce(new Promise((resolve) => (made = resolve)));
    const sharer = createRecapSharer(deps);
    const shared = sharer.share(PICTURE, TEXTS);
    sharer.release();
    made?.("file:///cache/late.png");
    await shared;
    expect(modules.shareAsync).not.toHaveBeenCalled();
    expect(order).toEqual(["release file:///cache/late.png"]);
  });

  it("releases the previous capture before the next one is made", async () => {
    const { deps, order } = fakes(true);
    const sharer = createRecapSharer(deps);
    await sharer.share(PICTURE, TEXTS);
    await sharer.share(PICTURE, TEXTS);
    expect(order).toEqual([
      "capture 1",
      "share file:///cache/recap-1.png",
      "release file:///cache/recap-1.png",
      "capture 2",
      "share file:///cache/recap-2.png",
    ]);
  });

  it("releases the last capture when the screen closes, once", async () => {
    const { deps, modules } = fakes(true);
    const sharer = createRecapSharer(deps);
    await sharer.share(PICTURE, TEXTS);
    sharer.release();
    sharer.release();
    expect(modules.releaseCapture).toHaveBeenCalledExactlyOnceWith("file:///cache/recap-1.png");
  });

  it("loads the packages once, however many times the picture is shared", async () => {
    const { deps } = fakes(true);
    const sharer = createRecapSharer(deps);
    await sharer.share(PICTURE, TEXTS);
    await sharer.share(PICTURE, TEXTS);
    await sharer.share(PICTURE, TEXTS);
    expect(deps.loadModules).toHaveBeenCalledOnce();
  });

  it("surfaces a failed capture without sharing, and a failed share sheet", async () => {
    const failing = fakes(true);
    vi.mocked(failing.modules.captureRef).mockRejectedValueOnce(new Error("view gone"));
    await expect(createRecapSharer(failing.deps).share(PICTURE, TEXTS)).rejects.toThrow(
      "view gone",
    );
    expect(failing.modules.shareAsync).not.toHaveBeenCalled();
    expect(failing.deps.shareText).not.toHaveBeenCalled();

    const busy = fakes(true);
    vi.mocked(busy.modules.shareAsync).mockRejectedValueOnce(new Error("sharing in progress"));
    const sharer = createRecapSharer(busy.deps);
    await expect(sharer.share(PICTURE, TEXTS)).rejects.toThrow("sharing in progress");
    sharer.release();
    expect(busy.modules.releaseCapture).toHaveBeenCalledOnce();
  });

  it("does not release a capture that never finished", async () => {
    const { deps, modules } = fakes(true);
    vi.mocked(modules.captureRef).mockRejectedValueOnce(new Error("view gone"));
    const sharer = createRecapSharer(deps);
    await expect(sharer.share(PICTURE, TEXTS)).rejects.toThrow();
    sharer.release();
    expect(modules.releaseCapture).not.toHaveBeenCalled();
  });
});
