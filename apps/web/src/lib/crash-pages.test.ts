import { EXPEDITION, MESSAGES } from "@questify/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import EverythingCrashed from "#src/app/global-error.tsx";

/** The page may import nothing, so what it copied is compared here. */
describe("the page for when everything has crashed", () => {
  const html = renderToStaticMarkup(EverythingCrashed({ retry: () => undefined }));

  it.each(["state.failed", "common.retry"] as const)("says %s in both languages", (key) => {
    expect(html).toContain(MESSAGES[key].ar);
    expect(html.replaceAll("&#x27;", "'")).toContain(MESSAGES[key].en);
  });

  it("wears the site's colours", () => {
    const { ink, paper, cream, pine } = EXPEDITION;
    expect(html.match(/#[0-9a-f]{6}/gu)?.toSorted()).toEqual(
      [ink, paper, cream, pine].map((colour) => colour.toLowerCase()).toSorted(),
    );
  });
});
