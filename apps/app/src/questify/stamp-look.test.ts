import { describe, expect, it } from "vitest";
import { ASKEW, emptyPlaces, INKS, LEAST_PLACES, stampLook } from "#src/questify/stamp-look.ts";

const events = Array.from({ length: 60 }, (_, at) => `event-${at}`);

describe("how a stamp was pressed", () => {
  it("looks the same every time, and stands askew only a little", () => {
    for (const id of events) {
      const look = stampLook(id);
      expect(stampLook(id)).toEqual(look);
      expect(INKS).toContain(look.ink);
      expect(Math.abs(look.turn)).toBeLessThanOrEqual(ASKEW);
      expect(Number.isInteger(look.turn)).toBe(true);
    }
  });

  it("uses every ink, and leans to both sides", () => {
    const looks = events.map(stampLook);
    expect(new Set(looks.map(({ ink }) => ink)).size).toBe(INKS.length);
    expect(looks.some(({ turn }) => turn < 0) && looks.some(({ turn }) => turn > 0)).toBe(true);
  });
});

describe("the empty places of the book", () => {
  it("makes an empty book look like a page of stamps", () => {
    expect(emptyPlaces(0, 2, true)).toBe(LEAST_PLACES);
    expect(emptyPlaces(0, 3, true)).toBe(6);
  });

  it("finishes the row and always leaves one place for the next event", () => {
    for (const columns of [2, 3])
      for (let stamps = 0; stamps < 20; stamps += 1) {
        const empty = emptyPlaces(stamps, columns, true);
        expect(empty).toBeGreaterThanOrEqual(1);
        expect((stamps + empty) % columns).toBe(0);
      }
  });

  it("has none while older stamps are still to come", () => {
    expect(emptyPlaces(20, 2, false)).toBe(0);
  });
});
