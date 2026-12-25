import { describe, expect, it } from "vitest";
import { mayRecord, nativeNow, readRecord } from "./native-record.mjs";

const record = { version: "1.0.9", settings: "aa", packages: { "expo-camera": "57.0.6" } };
const but = (change: Partial<typeof record>) => ({ ...record, ...change });
/** Expo's linker answers four questions in four processes: seconds on a calm machine, longer beside the whole suite. */
const PATIENCE_MS = 120_000;

describe("native parts and the version (AS-25)", () => {
  it(
    "are the ones written down: otherwise raise `version`, then run native-record.mjs",
    async () => {
      expect(await nativeNow()).toEqual(readRecord());
    },
    PATIENCE_MS,
  );

  it("does not write other native parts down under the same version, or a lower one", () => {
    const packages = { "expo-camera": "57.0.7" };
    expect(mayRecord(record, but({ packages }))).toBe(false);
    expect(mayRecord(record, but({ settings: "bb" }))).toBe(false);
    expect(mayRecord(record, but({ packages, version: "1.0.8" }))).toBe(false);
    // By number, not by letter: 1.0.10 comes after 1.0.9.
    expect(mayRecord(record, but({ packages, version: "1.0.10" }))).toBe(true);
  });

  it("writes them down under the same version while no build of it exists, and never under a lower one", () => {
    expect(mayRecord(record, but({ settings: "bb" }), true)).toBe(true);
    expect(mayRecord(record, but({ settings: "bb", version: "1.0.8" }), true)).toBe(false);
  });

  it("follows a version that was raised for another reason", () => {
    expect(mayRecord(record, but({ version: "1.1.0" }))).toBe(true);
  });
});
