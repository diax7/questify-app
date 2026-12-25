import { describe, expect, it } from "vitest";
import { linkTrouble } from "#src/lib/link-trouble.ts";

describe("what an answer says about a private link", () => {
  const cases: readonly [string, number | undefined, string][] = [
    ["too many tries", 429, "throttled"],
    ["the server knows no such link", 404, "lost"],
    ["the link was used", 409, "lost"],
    ["the first refusal there is", 400, "lost"],
    ["the last refusal there is", 499, "lost"],
    ["the server itself failed", 500, "failed"],
    ["the server is away for a moment", 503, "failed"],
    ["a good answer nobody can read", 200, "failed"],
    ["the connection dropped", 0, "failed"],
    ["no answer at all", undefined, "failed"],
  ];
  it.each(cases)("%s", (_name, status, expected) => {
    expect(linkTrouble(status)).toBe(expected);
  });
});
