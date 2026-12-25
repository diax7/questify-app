import type { ImageShareModules, RecapPicture, RecapShareDeps } from "#src/event/recap-share.ts";
import { browser } from "#src/platform/browser.ts";
import { canPaint, paintPicture } from "#src/story/paint.ts";

/** What a browser needs to hand a picture on, typed here because the app compiles without the DOM library. */
type FileBrowser = Readonly<{
  File?: new (parts: readonly unknown[], name: string, options: { type: string }) => unknown;
  navigator?: Readonly<{
    canShare?: (data: Readonly<{ files: readonly unknown[] }>) => boolean;
    share?: (data: Readonly<{ files: readonly unknown[] }>) => Promise<void>;
  }>;
}>;

const files = (): FileBrowser => globalThis as unknown as FileBrowser;

const NAME = "questify-story.png";
const TYPE = "image/png";

const pictureFile = (picture: unknown): unknown => {
  const { File } = files();
  return File === undefined ? null : new File([picture], NAME, { type: TYPE });
};

/** Whether this browser can hand such a file to its share sheet. */
const takes = (file: unknown): boolean => {
  const nav = files().navigator;
  return (
    file !== null && typeof nav?.share === "function" && nav.canShare?.({ files: [file] }) === true
  );
};

/** The player closed the share sheet: the same quiet end as on a phone, not a failure. */
const unlessClosed = (error: unknown): void => {
  if (!(error instanceof Error && error.name === "AbortError")) throw error;
};

/** The picture this browser painted last, or is painting. */
let painted: Readonly<{ of: RecapPicture; file: Promise<unknown> }> | undefined;

function paintedOf(picture: RecapPicture): Promise<unknown> {
  if (painted?.of !== picture) {
    const file = paintPicture(picture.parts, picture.fonts);
    painted = { of: picture, file };
    // One that failed is painted again with the next press.
    file.catch(() => {
      if (painted?.file === file) painted = undefined;
    });
  }
  return painted.file;
}

/** The pictures handed out so far, by the address the browser keeps them under. */
const KEPT = new Map<string, unknown>();

/** Without a share sheet for files, as on most computers, the picture is saved. */
function save(uri: string): void {
  const { document } = browser();
  if (document === undefined) throw new Error("This browser cannot save a picture.");
  const link = document.createElement("a");
  link.href = uri;
  link.download = NAME;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** The browser's hands for the picture: it paints it, and shares or saves the file. Nothing leaves this device. */
const loadModules = (): ImageShareModules => ({
  captureRef: async (picture) => {
    const file = await paintedOf(picture);
    const uri = browser().URL?.createObjectURL(file);
    if (uri === undefined) throw new Error("This browser cannot make a picture.");
    KEPT.set(uri, file);
    return uri;
  },
  releaseCapture: (uri) => {
    KEPT.delete(uri);
    // A download starts with the press; it still needs its address for a moment.
    setTimeout(() => browser().URL?.revokeObjectURL(uri), 1000);
  },
  shareAsync: async (uri) => {
    const file = pictureFile(KEPT.get(uri));
    if (!takes(file)) return save(uri);
    // Called on the navigator itself: a detached `share` throws "Illegal invocation" in a real browser.
    await files()
      .navigator?.share?.({ files: [file] })
      .catch(unlessClosed);
  },
});

const modulesPresent = (): boolean => canPaint() && browser().URL !== undefined;

/** What the button does here: a picture is shared where the browser takes files, else saved; a line of text is the last way. */
export function recapWay(): "share" | "save" | null {
  if (modulesPresent()) return takes(pictureFile("")) ? "share" : "save";
  return typeof browser().navigator?.share === "function" ? "share" : null;
}

/** Paints the picture while the player looks at it: a browser opens its share sheet only right after a press. */
export function prepareRecap(picture: RecapPicture): void {
  // What goes wrong here comes back with the press, which says so.
  if (modulesPresent()) paintedOf(picture).catch(() => undefined);
}

export const recapShareDeps: RecapShareDeps = {
  modulesPresent,
  loadModules,
  shareText: async (message) => {
    const nav = browser().navigator;
    if (nav?.share === undefined) throw new Error("Sharing is not available.");
    await nav.share({ text: message }).catch(unlessClosed);
  },
};
