import { afterEach, describe, expect, it, vi } from "vitest";
import { canShare, openShareSheet } from "#src/platform/share.web.ts";

afterEach(() => vi.unstubAllGlobals());

const browserWith = (share: unknown) => vi.stubGlobal("navigator", { share });

describe("the browser's share sheet", () => {
  it("is not there in many a desktop browser", async () => {
    browserWith(undefined);
    expect(canShare()).toBe(false);
    expect(await openShareSheet("Come!")).toBe("failed");
  });

  it("gets the text, called on the browser itself, and resolves with nothing once it was shared", async () => {
    const heard: unknown[] = [];
    const navigator = {
      share(this: unknown, data: unknown) {
        heard.push(data);
        // A browser refuses the call when it is taken off its own object.
        return this === navigator ? Promise.resolve() : Promise.reject(new TypeError("Illegal"));
      },
    };
    vi.stubGlobal("navigator", navigator);
    expect(canShare()).toBe(true);
    expect(await openShareSheet("Come!")).toBe("shared");
    expect(heard).toEqual([{ text: "Come!" }]);
  });

  it("tells one that was put away from one that did not open", async () => {
    browserWith(() => Promise.reject(new DOMException("closed", "AbortError")));
    expect(await openShareSheet("Come!")).toBe("closed");
    browserWith(() => Promise.reject(new DOMException("no", "NotAllowedError")));
    expect(await openShareSheet("Come!")).toBe("failed");
  });
});
