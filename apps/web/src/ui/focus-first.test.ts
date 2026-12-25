import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focusFirst } from "#src/ui/focus-first.ts";

const frames: (() => void)[] = [];

/** Draws until nobody asks for one more frame, and says how many that were. */
function drawAll(): number {
  let drawn = 0;
  for (let next = frames.shift(); next !== undefined; next = frames.shift()) {
    next();
    drawn += 1;
  }
  return drawn;
}

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (draw: () => void) => frames.push(draw));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const wrongField = (fold: object | null = null) => ({
  closest: () => fold,
  focus: vi.fn(),
  scrollIntoView: vi.fn(),
});

/** A form whose wrong field is marked from the look `from` on; without a field nothing in it is ever marked. */
function formWith(field: object | null, { from = 1, isConnected = true } = {}): ParentNode {
  let looks = 0;
  const querySelector = () => {
    looks += 1;
    return looks < from ? null : field;
  };
  return { querySelector, isConnected } as unknown as ParentNode;
}

describe("after a refused save", () => {
  it("puts the focus on the first wrong field, out of a part that is folded away", () => {
    const outer = { open: false, parentElement: null };
    const inner = { open: false, parentElement: { closest: () => outer } };
    const field = wrongField(inner);
    const nowhere = vi.fn();
    focusFirst(formWith(field, { from: 3 }), nowhere);
    expect(drawAll()).toBe(3);
    expect(field.focus).toHaveBeenCalledOnce();
    expect(field.scrollIntoView).toHaveBeenCalledOnce();
    expect([inner.open, outer.open]).toEqual([true, true]);
    expect(nowhere).not.toHaveBeenCalled();
  });

  it("is told once when nothing on the form is marked", () => {
    const nowhere = vi.fn();
    focusFirst(formWith(null), nowhere);
    drawAll();
    expect(nowhere).toHaveBeenCalledOnce();
  });

  it("says nothing of a form that was closed meanwhile", () => {
    const nowhere = vi.fn();
    focusFirst(formWith(null, { isConnected: false }), nowhere);
    drawAll();
    expect(nowhere).not.toHaveBeenCalled();
  });
});
