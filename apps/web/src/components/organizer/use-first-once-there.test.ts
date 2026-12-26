import { afterEach, describe, expect, it, vi } from "vitest";
import { isOnTitle } from "#src/components/organizer/use-first-once-there.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Something on the page that a selector finds, or does not. */
const thing = (matches: boolean): Element => ({ matches: () => matches }) as unknown as Element;

describe("a drawer whose form was still being read", () => {
  it("moves on to its first field only from where it had put the person itself", () => {
    const body = thing(false);
    vi.stubGlobal("document", { body });
    expect([isOnTitle(thing(true)), isOnTitle(body), isOnTitle(null)]).toEqual([true, true, true]);
    // The close button, or a field that was there before the rest.
    expect(isOnTitle(thing(false))).toBe(false);
  });
});
