import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SOUND_NAMES, sound } from "./app-sounds.mjs";

const FOLDER = join(import.meta.dirname, "../apps/app/assets/sounds");
const RATE = 32_000;

const samplesOf = (file: Buffer): number[] =>
  Array.from({ length: (file.length - 44) / 2 }, (_, i) => file.readInt16LE(44 + i * 2) / 32_768);

describe("the sounds of the app", () => {
  it("are exactly what the script makes, and nothing else", () => {
    const files = SOUND_NAMES.map((name) => `${name}.wav`);
    expect(readdirSync(FOLDER).toSorted()).toEqual(files.toSorted());
    for (const name of SOUND_NAMES) {
      expect(readFileSync(join(FOLDER, `${name}.wav`)).equals(sound(name)), name).toBe(true);
    }
  });

  it.each(SOUND_NAMES)("%s starts at once, never clips and ends without a click", (name) => {
    const samples = samplesOf(readFileSync(join(FOLDER, `${name}.wav`)));
    const peak = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    expect(peak).toBeGreaterThan(0.2);
    expect(peak).toBeLessThan(0.95);
    const start = samples.findIndex((value) => Math.abs(value) > peak * 0.15) / RATE;
    expect(start).toBeLessThan(name === "light" ? 0.2 : 0.02);
    expect(Math.abs(samples[0] ?? 1)).toBeLessThan(0.001);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });
});
