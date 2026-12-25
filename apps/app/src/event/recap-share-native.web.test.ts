import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecapSharer, type RecapPicture } from "#src/event/recap-share.ts";

const paint = vi.hoisted(() => ({
  canPaint: vi.fn<() => boolean>(),
  paintPicture: vi.fn<() => Promise<unknown>>(),
}));
vi.mock("#src/story/paint.ts", () => paint);

const { prepareRecap, recapShareDeps, recapWay } =
  await import("#src/event/recap-share-native.web.ts");

const TEXTS = { message: "My story from Najd Meetup", dialogTitle: "Share your story" };
/** A new one each time: the browser keeps what it painted for the very same picture. */
const picture = (): RecapPicture => ({
  view: { current: null },
  parts: [],
  fonts: { heading: "Heading", label: "Label", body: "Body" },
});

type Shared = Readonly<{ files?: readonly File[]; text?: string }>;

/** A browser whose share sheet takes files. Like a real one, it refuses a `share` that is not called on itself. */
function phone(answer: () => Promise<void> = () => Promise.resolve()) {
  const shared: Shared[] = [];
  const nav = {
    canShare: ({ files }: Shared) => files?.every(({ type }) => type === "image/png") === true,
    share(this: unknown, data: Shared) {
      if (this !== nav) throw new TypeError("Illegal invocation");
      shared.push(data);
      return answer();
    },
  };
  vi.stubGlobal("navigator", nav);
  return shared;
}

/** A computer: it has no share sheet, but it saves what a link leads to. */
function computer() {
  const link = { href: "", download: "", click: vi.fn(), remove: vi.fn(), style: { display: "" } };
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("document", { createElement: () => link, body: { appendChild: vi.fn() } });
  return link;
}

const refusal = (name: string) => Object.assign(new Error(name), { name });

beforeEach(() => {
  paint.canPaint.mockReset().mockReturnValue(true);
  paint.paintPicture.mockReset().mockImplementation(async () => new Blob(["the picture"]));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("what the button does in a browser", () => {
  it("shares the picture where the share sheet takes files, and saves it where there is none", () => {
    phone();
    expect(recapWay()).toBe("share");
    computer();
    expect(recapWay()).toBe("save");
    vi.stubGlobal("navigator", { share: async () => undefined, canShare: () => false });
    expect(recapWay()).toBe("save");
  });

  it("shares the line of text in a browser that cannot paint, and is not there when nothing works", () => {
    paint.canPaint.mockReturnValue(false);
    vi.stubGlobal("navigator", { share: async () => undefined });
    expect(recapWay()).toBe("share");
    vi.stubGlobal("navigator", {});
    expect(recapWay()).toBeNull();
  });
});

describe("a picture shared from a browser", () => {
  it("goes alone, as a PNG with a name: no text, no link", async () => {
    const shared = phone();
    expect(await createRecapSharer(recapShareDeps).share(picture(), TEXTS)).toBe("image");
    expect(shared).toHaveLength(1);
    expect(Object.keys(shared[0] ?? {})).toEqual(["files"]);
    const [file] = shared[0]?.files ?? [];
    expect(file).toMatchObject({ name: "questify-story.png", type: "image/png" });
    expect(await file?.text()).toBe("the picture");
  });

  it("is painted while the player looks at it, and only once", async () => {
    phone();
    const story = picture();
    const sharer = createRecapSharer(recapShareDeps);
    prepareRecap(story);
    expect(paint.paintPicture).toHaveBeenCalledOnce();
    await sharer.share(story, TEXTS);
    await sharer.share(story, TEXTS);
    expect(paint.paintPicture).toHaveBeenCalledOnce();
    // In the other language it is another picture.
    await sharer.share(picture(), TEXTS);
    expect(paint.paintPicture).toHaveBeenCalledTimes(2);
  });

  it("is painted again with the next press when that went wrong", async () => {
    const shared = phone();
    const story = picture();
    paint.paintPicture.mockRejectedValueOnce(new Error("no picture"));
    const sharer = createRecapSharer(recapShareDeps);
    prepareRecap(story);
    await expect(sharer.share(story, TEXTS)).rejects.toThrow("no picture");
    expect(await sharer.share(story, TEXTS)).toBe("image");
    expect(shared).toHaveLength(1);
  });

  it("ends quietly when the share sheet is closed, and says any other failure", async () => {
    phone(() => Promise.reject(refusal("AbortError")));
    await expect(createRecapSharer(recapShareDeps).share(picture(), TEXTS)).resolves.toBe("image");
    phone(() => Promise.reject(refusal("NotAllowedError")));
    await expect(createRecapSharer(recapShareDeps).share(picture(), TEXTS)).rejects.toThrow(
      "NotAllowedError",
    );
  });
});

describe("a picture saved on a computer", () => {
  it("is a named download, whose address is given back a moment after the story closes", async () => {
    vi.useFakeTimers();
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const link = computer();
    const sharer = createRecapSharer(recapShareDeps);
    expect(await sharer.share(picture(), TEXTS)).toBe("image");
    expect(link.href).toMatch(/^blob:/);
    expect(link.download).toBe("questify-story.png");
    expect(link.click).toHaveBeenCalledOnce();
    expect(link.remove).toHaveBeenCalledOnce();
    sharer.release();
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledExactlyOnceWith(link.href);
  });
});

describe("the line of text", () => {
  it("is the last way: only for a browser that cannot paint", async () => {
    paint.canPaint.mockReturnValue(false);
    const shared = phone();
    prepareRecap(picture());
    expect(await createRecapSharer(recapShareDeps).share(picture(), TEXTS)).toBe("text");
    expect(shared).toEqual([{ text: "My story from Najd Meetup" }]);
    expect(paint.paintPicture).not.toHaveBeenCalled();
  });

  it("ends quietly when the share sheet is closed, and says any other failure", async () => {
    phone(() => Promise.reject(refusal("AbortError")));
    await expect(recapShareDeps.shareText("My story")).resolves.toBeUndefined();
    phone(() => Promise.reject(refusal("NotAllowedError")));
    await expect(recapShareDeps.shareText("My story")).rejects.toThrow("NotAllowedError");
    vi.stubGlobal("navigator", {});
    await expect(recapShareDeps.shareText("My story")).rejects.toThrow("not available");
  });
});
