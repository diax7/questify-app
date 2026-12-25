import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({}));
vi.mock("react-native-safe-area-context", () => ({}));
const { LANTERN_ASPECT, lanternsIn, sceneRoom } = await import("#src/components/arrival-room.ts");
const { GATE_ASPECT, gateIn } = await import("#src/join/gate-room.ts");

const PHONES = [
  { width: 320, height: 568, top: 20 },
  { width: 320, height: 640, top: 0 },
  { width: 360, height: 780, top: 30 },
  { width: 390, height: 844, top: 47 },
  { width: 430, height: 932, top: 59 },
] as const;

describe("the lanterns of the steps", () => {
  const LANTERNS = [...PHONES, { width: 1280, height: 800, top: 0 }];

  it.each(LANTERNS)("lead the picture at $width × $height", ({ top, ...window }) => {
    const room = sceneRoom(window, top, "steps");
    const gate = gateIn(room);
    const lanterns = lanternsIn(room, top, 3).map(({ large }) => large);
    const [first, middle, last] = lanterns as [
      (typeof lanterns)[0],
      (typeof lanterns)[0],
      (typeof lanterns)[0],
    ];
    const foot = ({ rope, width }: typeof first) => rope + width / LANTERN_ASPECT;
    // The middle one hangs over the gate, the others as far from it on both sides, clear of the way back.
    expect(foot(middle)).toBeLessThanOrEqual(gate.y);
    expect(middle.x - first.x).toBe(last.x - middle.x);
    expect(first.rope).toBe(last.rope);
    expect(first.rope).toBeGreaterThan(middle.rope);
    if (!room.wide) expect(first.x - first.width / 2).toBeGreaterThan(18);
    if (!room.wide) expect(first.rope, "under Back").toBeGreaterThan(top + 34);
    expect(foot(last)).toBeLessThan(room.height);
    expect(first.width).toBeGreaterThan(30);
  });

  it.each(LANTERNS)("fit over the words while a person types, at $width × $height", (phone) => {
    const { top, ...window } = phone;
    const room = sceneRoom(window, top, "steps");
    const small = lanternsIn(room, top, 3).map((lantern) => lantern.small);
    for (const { rope, width } of small) {
      expect(rope + width / LANTERN_ASPECT).toBeLessThanOrEqual(room.folded + 1);
      expect(width).toBeGreaterThanOrEqual(18);
    }
    const [first, second] = small.map(({ x }) => x) as [number, number];
    expect(second - first, "air between them").toBeGreaterThan((small[0]?.width ?? 0) * 1.5);
  });
});

describe("the room of the gate", () => {
  it("is as high as the design asks on the smallest and on a common phone", () => {
    expect(sceneRoom(PHONES[0], 20).height).toBe(168);
    expect(sceneRoom(PHONES[3], 47).height).toBe(280);
    expect(gateIn(sceneRoom(PHONES[0], 20))).toMatchObject({ width: 220, height: 148 });
    expect(gateIn(sceneRoom(PHONES[3], 47))).toMatchObject({ width: 320, height: 215 });
  });

  it("gives 40 points to the words of an event, and keeps its size where there is sky left", () => {
    for (const { top, ...window } of PHONES)
      expect(sceneRoom(window, top, "card").height).toBe(sceneRoom(window, top).height - 40);
    const phone = { width: 390, height: 844 };
    expect(gateIn(sceneRoom(phone, 0, "card")).width).toBe(gateIn(sceneRoom(phone, 0)).width);
  });

  it.each(PHONES)("keeps the whole gate in view at $width × $height", ({ top, ...window }) => {
    for (const kind of ["plain", "card", "line", "steps"] as const) {
      const room = sceneRoom(window, top, kind);
      const gate = gateIn(room);
      expect(gate.y, "below the line at the top").toBeGreaterThanOrEqual(room.clear);
      expect(gate.y + gate.height, "on the lower edge").toBe(room.height);
      expect(gate.x).toBeGreaterThanOrEqual(0);
      expect(gate.x + gate.width).toBeLessThanOrEqual(room.width);
      expect(gate.width / gate.height).toBeCloseTo(GATE_ASPECT, 1);
    }
  });

  it("stands smaller behind the lanterns of the steps", () => {
    for (const { top, ...window } of PHONES) {
      const before = gateIn(sceneRoom(window, top)).height;
      const behind = gateIn(sceneRoom(window, top, "steps")).height;
      expect(behind / before, `${window.width} × ${window.height}`).toBeGreaterThan(0.45);
      expect(behind / before, `${window.width} × ${window.height}`).toBeLessThan(0.66);
    }
    const wide = { width: 1280, height: 800 };
    const beside = gateIn(sceneRoom(wide, 0, "steps"));
    expect(beside.width).toBe(288);
    expect(beside.y + beside.height, "low in its frame").toBeGreaterThan(764 * 0.72);
  });

  it("stands beside the page in a wide window, inside a frame", () => {
    const room = sceneRoom({ width: 1280, height: 800 }, 0);
    expect(room).toMatchObject({ wide: true, width: 640, height: 800, clear: 56, share: 1 });
    const gate = gateIn(room);
    expect(gate.scene).toEqual({ width: 604, height: 764 });
    expect(gate.width).toBeLessThanOrEqual(480);
    expect(gate.y).toBeGreaterThan(room.clear);
    // A phone on its side is wide but low: the picture stays above the page.
    expect(sceneRoom({ width: 900, height: 390 }, 0).wide).toBe(false);
  });
});
