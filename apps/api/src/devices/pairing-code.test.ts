import { describe, expect, it } from "vitest";
import {
  PAIRING_ALPHABET,
  formatPairingCode,
  generatePairingCode,
  normalizePairingCode,
} from "#src/devices/pairing-code";

describe("pairing codes (T-309)", () => {
  it("uses 31 characters without 0, O, 1, I and L", () => {
    expect(PAIRING_ALPHABET).toHaveLength(31);
    for (const excluded of ["0", "O", "1", "I", "L"]) {
      expect(PAIRING_ALPHABET).not.toContain(excluded);
    }
    expect(new Set(PAIRING_ALPHABET).size).toBe(31);
  });

  it("draws 8 characters of the alphabet, and uses all of it", () => {
    const seen = new Set<string>();
    for (let round = 0; round < 400; round += 1) {
      const code = generatePairingCode();
      expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/);
      for (const character of code) {
        seen.add(character);
      }
    }
    expect(seen.size).toBe(31);
  });

  it("shows a code as two groups of four", () => {
    expect(formatPairingCode("ABCDEFGH")).toBe("ABCD-EFGH");
  });

  it("ignores case, dashes and spaces; refuses the excluded letters and any other length", () => {
    expect(normalizePairingCode("abcd-efgh")).toBe("ABCDEFGH");
    expect(normalizePairingCode(" AB CD - EF GH ")).toBe("ABCDEFGH");
    expect(normalizePairingCode("ABCDEFG")).toBeUndefined();
    expect(normalizePairingCode("ABCDEFGHJ")).toBeUndefined();
    expect(normalizePairingCode("ABCDEFG0")).toBeUndefined();
    expect(normalizePairingCode("ABCDEFGO")).toBeUndefined();
    expect(normalizePairingCode("ABCDEFGI")).toBeUndefined();
    expect(normalizePairingCode("ABCDEFG1")).toBeUndefined();
    expect(normalizePairingCode("ABCDEFGL")).toBeUndefined();
    expect(normalizePairingCode("ABCD_EFG")).toBeUndefined();
    expect(normalizePairingCode("")).toBeUndefined();
  });
});
