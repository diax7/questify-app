import { describe, expect, it } from "vitest";
import { scrollTo } from "#src/components/scroll-to.ts";

/** A page 400 high that begins 100 below the top of the window and has been scrolled by 50. */
const page = { edge: 100, room: 400, start: 50, covered: 0 };

describe("bringing a part of a page into view", () => {
  it("puts it at the top, with a little air and clear of a line that floats over the page", () => {
    expect(scrollTo({ y: 350, height: 60 }, page, "top")).toBe(280);
    expect(scrollTo({ y: 350, height: 60 }, { ...page, covered: 56 }, "top")).toBe(224);
    expect(scrollTo({ y: 55, height: 60 }, page, "top")).toBe(0);
  });

  it("leaves a page alone that shows all of it already", () => {
    expect(scrollTo({ y: 350, height: 60 }, page, "whole")).toBeNull();
    expect(scrollTo({ y: 428, height: 60 }, page, "whole")).toBeNull();
  });

  it("goes only as far as it takes to see its end, with 12 under it", () => {
    // It ends at 540, the page at 500: 40 are hidden, and 50 have been scrolled before.
    expect(scrollTo({ y: 480, height: 60 }, page, "whole")).toBe(50 + 40 + 12);
  });

  it("goes back up to one that stands above, and shows the beginning of one that is higher than the page", () => {
    expect(scrollTo({ y: 80, height: 60 }, page, "whole")).toBe(10);
    expect(scrollTo({ y: 200, height: 900 }, page, "whole")).toBe(130);
  });
});
