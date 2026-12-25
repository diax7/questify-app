import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AVATARS } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { FAMILIES } from "#src/art/meaning.ts";
import {
  closeHeight,
  deskRoom,
  figurePlace,
  FIGURES,
  hallHeight,
  hallWidth,
  stageRoom,
  type Place,
  type StageRoom,
} from "#src/screens/stage-room.ts";

const PICTURES = join(import.meta.dirname, "..", "..", "assets", "trail");
const PHONES = [320, 360, 390, 430, 560];
const figures = Object.keys(FIGURES) as (keyof typeof FIGURES)[];

const bottom = (place: Place) => place.y + place.height;
const end = (place: Place) => place.x + place.width;

/** Every way the stage is laid out: the hall, and the close view as high as a page or a sheet gives it. */
const rooms = (width: number): readonly StageRoom[] => [
  stageRoom("hall", width),
  stageRoom("close", width),
  stageRoom("close", width, closeHeight(width) + 90),
  // A page that has less room than the stage needs gets the whole stage all the same.
  stageRoom("close", width, 120),
];

/** The width and height in the head of a WebP file with an alpha channel. */
function shapeOf(name: string): number {
  const file = readFileSync(join(PICTURES, `${name}.webp`));
  const kind = file.toString("latin1", 12, 16);
  if (kind === "VP8X") return (file.readUIntLE(24, 3) + 1) / (file.readUIntLE(27, 3) + 1);
  if (kind === "VP8L") {
    const bits = file.readUInt32LE(21);
    return ((bits & 0x3fff) + 1) / (((bits >> 14) & 0x3fff) + 1);
  }
  throw new Error(`${name} has no alpha channel`);
}

describe("the stage a character stands on", () => {
  it("knows how tall every character stands, in the shape of its own picture", () => {
    expect([...figures].sort()).toEqual([...(FAMILIES["figures"] ?? [])].sort());
    expect(figures.length).toBeGreaterThanOrEqual(AVATARS.length);
    for (const name of figures) expect(FIGURES[name]?.aspect).toBeCloseTo(shapeOf(name), 2);
  });

  it("shows every character whole, on every phone, near and far", () => {
    for (const width of PHONES)
      for (const room of rooms(width))
        for (const name of figures) {
          const { figure } = figurePlace(room, name);
          expect(figure.y).toBeGreaterThanOrEqual(0);
          expect(figure.x).toBeGreaterThanOrEqual(0);
          expect(end(figure)).toBeLessThanOrEqual(width);
          expect(bottom(figure)).toBeCloseTo(room.feet, 5);
        }
  });

  it("keeps the ring, the crest and the plate inside what is shown", () => {
    for (const width of PHONES)
      for (const room of rooms(width))
        for (const place of [room.ring, room.crest, room.plate]) {
          expect(place.y).toBeGreaterThanOrEqual(0);
          expect(bottom(place)).toBeLessThanOrEqual(room.height);
          expect(place.x).toBeGreaterThanOrEqual(0);
          expect(end(place)).toBeLessThanOrEqual(width);
        }
  });

  it("leaves the plate room for a title of two words on the smallest phone", () => {
    for (const width of [284, ...PHONES])
      for (const { plate } of rooms(width)) expect(plate.width).toBeGreaterThanOrEqual(200);
  });

  it("strikes a new crest large in the middle, clear of the lanterns and above the plate", () => {
    for (const width of PHONES) {
      const { struck, crest, plate } = stageRoom("hall", width);
      expect(struck.x + struck.width / 2).toBeCloseTo(width / 2, 5);
      expect(struck.y).toBeGreaterThanOrEqual(0);
      expect(bottom(struck)).toBeLessThan(plate.y);
      expect(struck.width).toBeGreaterThan(crest.width * 2);
      expect(struck.width / struck.height).toBeCloseTo(crest.width / crest.height, 5);
    }
  });

  it("covers its whole width with the painting, and never shows past its lower edge", () => {
    for (const width of PHONES)
      for (const room of rooms(width)) {
        expect(room.painting.x).toBeLessThanOrEqual(0.001);
        expect(end(room.painting)).toBeGreaterThanOrEqual(width - 0.001);
        expect(bottom(room.painting)).toBeGreaterThanOrEqual(room.height - 1);
      }
  });

  it("stays whole over a page's rows, in the lowest and the widest window, with its plate clear of the paper", () => {
    const LAP = 26;
    for (const [width, height] of [
      [320, 568],
      [320, 640],
      [390, 844],
      [430, 932],
      [844, 390],
      [1280, 800],
    ] as const) {
      const room = deskRoom({ width, height }, 560, LAP);
      expect(room.width).toBeLessThanOrEqual(width);
      expect(end(room.painting)).toBeGreaterThanOrEqual(room.width - 0.001);
      expect(bottom(room.painting)).toBeGreaterThanOrEqual(room.height - 1);
      expect(bottom(room.plate)).toBeLessThanOrEqual(room.height - LAP);
      expect(room.height).toBeLessThan(height * 0.62);
      for (const name of figures) {
        const { figure } = figurePlace(room, name);
        expect(figure.y).toBeGreaterThanOrEqual(0);
        expect(figure.x).toBeGreaterThanOrEqual(0);
        expect(end(figure)).toBeLessThanOrEqual(room.width);
      }
    }
  });

  it("fills a phone, and in a wide window leaves room for what comes after it at the first look", () => {
    for (const width of PHONES) expect(hallWidth({ width, height: 640 }, 560)).toBe(width);
    for (const [width, height] of [
      [768, 1024],
      [1280, 800],
      [1366, 768],
    ] as const) {
      const hall = hallWidth({ width, height }, 560);
      expect(hall).toBeLessThanOrEqual(560);
      expect(hallHeight(hall) + 270).toBeLessThanOrEqual(height);
    }
    expect(hallWidth({ width: 1440, height: 1100 }, 560)).toBe(560);
    expect(hallWidth({ width: 1280, height: 500 }, 560)).toBe(390);
  });

  it("leaves a third of the hall as floor for the words under the character", () => {
    for (const width of PHONES) {
      const { floor, plate, height } = stageRoom("hall", width);
      expect(floor).toBeGreaterThan(bottom(plate) - 1);
      expect(floor).toBeLessThan(height);
    }
  });
});
