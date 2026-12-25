import { afterEach, describe, expect, it, vi } from "vitest";
import { announceBack, BACK_PRESSED } from "#src/lib/back-button.ts";

afterEach(() => vi.unstubAllGlobals());

const hold = (pressed: Event) => pressed.preventDefault();

/** A window with the early listener, and a router that started after it. */
function app() {
  const window = new EventTarget();
  vi.stubGlobal("window", window);
  announceBack();
  const follow = vi.fn<() => void>();
  window.addEventListener("popstate", follow);
  return { window, follow };
}

describe("the browser's Back button", () => {
  it("is followed by the router when nobody holds it", () => {
    const { window, follow } = app();
    window.dispatchEvent(new Event("popstate"));
    expect(follow).toHaveBeenCalledOnce();
  });

  it("is not followed while a page holds it, and is again once the page lets go", () => {
    const { window, follow } = app();
    window.addEventListener(BACK_PRESSED, hold);
    window.dispatchEvent(new Event("popstate"));
    expect(follow).not.toHaveBeenCalled();
    window.removeEventListener(BACK_PRESSED, hold);
    window.dispatchEvent(new Event("popstate"));
    expect(follow).toHaveBeenCalledOnce();
  });
});
