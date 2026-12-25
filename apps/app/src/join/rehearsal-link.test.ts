import { describe, expect, it } from "vitest";
import { rehearsalIn, rehearsalInLink } from "#src/join/rehearsal-link.ts";

describe("the code of a rehearsal", () => {
  it("is read from the address in its QR code, whole or as its path alone", () => {
    for (const address of [
      "questify://rehearsal/K7PM-2QXA",
      "questify://rehearsal/k7pm-2qxa",
      "questify:///rehearsal/K7PM-2QXA/",
      "/rehearsal/K7PM-2QXA",
    ])
      expect(rehearsalInLink(address), address).toBe("K7PM-2QXA");
  });

  it("is not an address by itself, and has one shape", () => {
    for (const text of [
      "K7PM-2QXA",
      "/K7PM-2QXA",
      "questify://rehearsal/K7PM2QXA",
      "questify://rehearsal/K7PM-2QX1",
      "questify://rehearsal/K7PM-2QXA?x=1",
      "https://questify.nafes.com/rehearsal/K7PM-2QXA",
      "",
    ])
      expect(rehearsalInLink(text), text).toBeNull();
  });

  it("counts either way where a person joins with it: typed, pasted or scanned", () => {
    for (const text of ["K7PM-2QXA", " k7pm-2qxa ", " questify://rehearsal/K7PM-2QXA\n"])
      expect(rehearsalIn(text), text).toBe("K7PM-2QXA");
    for (const text of ["LANTERN", "K7PM 2QXA", "https://questify.nafes.com/en/e/LANTERN"])
      expect(rehearsalIn(text), text).toBeNull();
  });
});
