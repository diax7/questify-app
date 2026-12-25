import { describe, expect, it } from "vitest";
import { handleIn, handleOf } from "#src/lib/players.ts";

describe("a player's name on the dashboard", () => {
  it("is the username with its @", () => {
    expect(handleOf("sara_k", "en")).toBe("@sara_k");
  });

  it("stays whole inside a sentence, so Arabic does not move the @ to its other end", () => {
    expect(handleIn("sara_k", "ar")).toBe("\u2068@sara_k\u2069");
  });

  it("names a deleted account as one, in both languages and without @", () => {
    expect(handleOf(null, "en")).toBe("Deleted account");
    expect(handleOf(null, "ar")).toBe("حساب محذوف");
    expect(handleIn(null, "ar")).toBe("\u2068حساب محذوف\u2069");
  });
});
