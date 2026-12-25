import { afterEach, describe, expect, it, vi } from "vitest";
import { pickPhoto } from "#src/event/photo-picker.web.ts";

const answers = vi.hoisted(() => ({ next: (): Promise<unknown> => Promise.resolve(null) }));
vi.mock("expo-image-picker", () => ({
  launchCameraAsync: () => answers.next(),
  launchImageLibraryAsync: () => answers.next(),
}));

const FILE = new Blob(["whole"], { type: "image/png", lastModified: 0 });
const picked = (width: number, height: number) => () =>
  Promise.resolve({
    canceled: false,
    assets: [{ uri: "data:whole", mimeType: "image/png", file: FILE, width, height }],
  });

/** A browser whose canvas answers with `made`. */
function browserDraws(made: Blob | null, decode: () => Promise<void> = async () => undefined) {
  const drawImage = vi.fn();
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage }),
    toBlob: (done: (blob: Blob | null) => void) => done(made),
  };
  vi.stubGlobal("document", { createElement: () => canvas });
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      decode = decode;
    },
  );
  return { canvas, drawImage };
}

describe("a photo in a browser", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is drawn smaller before it is sent, and never as large as it was", async () => {
    const small = new Blob(["small"], { type: "image/jpeg", lastModified: 0 });
    const { canvas, drawImage } = browserDraws(small);
    answers.next = picked(6000, 8000);
    const answer = await pickPhoto("library");
    expect(answer).toEqual({
      kind: "picked",
      photo: { uri: "data:whole", type: "image/jpeg", file: small },
    });
    expect([canvas.width, canvas.height]).toEqual([1536, 2048]);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1536, 2048);
  });

  it.each([
    ["the browser gives nothing back", () => browserDraws(null)],
    ["it cannot be read", () => browserDraws(null, () => Promise.reject(new Error("broken")))],
  ])("goes as it is when %s", async (_why, stub) => {
    stub();
    answers.next = picked(6000, 8000);
    expect(await pickPhoto("camera")).toEqual({
      kind: "picked",
      photo: { uri: "data:whole", type: "image/png", file: FILE },
    });
  });

  it("goes as it is when it is small enough, and says when the browser could not read the file", async () => {
    answers.next = picked(1200, 900);
    expect(await pickPhoto("library")).toMatchObject({ photo: { file: FILE } });
    answers.next = () => Promise.reject(new Error("unreadable"));
    expect(await pickPhoto("library")).toEqual({ kind: "failed" });
  });
});
