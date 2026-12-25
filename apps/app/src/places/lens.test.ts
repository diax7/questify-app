import { describe, expect, it } from "vitest";
import { CLOSEST, WHOLE, centred, held, pinch, sees, zoomed } from "#src/places/lens.ts";

const size = { width: 400, height: 300 };
/** What of the paper lies under a point of the window. */
const under = ({ zoom, x, y }: { zoom: number; x: number; y: number }, at = { x: 0, y: 0 }) => ({
  x: (at.x - x) / zoom,
  y: (at.y - y) / zoom,
});

describe("how a map is looked at", () => {
  it("never shows the table behind the paper, and never comes closer than the picture bears", () => {
    expect(held({ zoom: 0.4, x: 50, y: -80 }, size)).toEqual(WHOLE);
    expect(held({ zoom: 2, x: 30, y: -900 }, size)).toEqual({ zoom: 2, x: 0, y: -300 });
    expect(held({ zoom: 99, x: 0, y: 0 }, size).zoom).toBe(CLOSEST);
  });

  it("keeps what lies under the fingers where it is", () => {
    const at = { x: 300, y: 100 };
    const closer = zoomed(WHOLE, 2, at, size);
    expect(under(closer, at)).toEqual(at);
    const closest = zoomed(closer, 3, { x: 200, y: 150 }, size);
    expect(under(closest, { x: 200, y: 150 })).toEqual(under(closer, { x: 200, y: 150 }));
    expect(zoomed(closest, 1, at, size)).toEqual(WHOLE);
  });

  it("brings a place to the middle, and one at the edge as near to it as the paper goes", () => {
    expect(under(centred({ x: 210, y: 140 }, 2, size), { x: 200, y: 150 })).toEqual({
      x: 210,
      y: 140,
    });
    expect(centred({ x: 0, y: 300 }, 2, size)).toEqual({ zoom: 2, x: 0, y: -300 });
  });

  it("knows whether a place can be seen", () => {
    expect(sees(WHOLE, { x: 200, y: 150 }, size)).toBe(true);
    expect(sees(WHOLE, { x: 4, y: 150 }, size)).toBe(false);
    expect(sees({ zoom: 2, x: -400, y: 0 }, { x: 100, y: 60 }, size)).toBe(false);
  });

  it("measures two fingers, also when they are on one spot", () => {
    expect(pinch({ x: 0, y: 0 }, { x: 30, y: 40 })).toEqual({
      apart: 50,
      middle: { x: 15, y: 20 },
    });
    expect(pinch({ x: 5, y: 5 }, { x: 5, y: 5 }).apart).toBe(1);
  });
});
