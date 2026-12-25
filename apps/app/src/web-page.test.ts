import { EXPEDITION } from "@questify/shared";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/** The page a browser gets before the app is there. Expo puts the title, the language and the app's script into it. */
const page = readFileSync(join(import.meta.dirname, "../public/index.html"), "utf8");

it("has the app's paper from its first byte, and what Expo fills in", () => {
  expect(page).toContain(`background: ${EXPEDITION.paper.toLowerCase()};`);
  for (const part of ["%LANG_ISO_CODE%", "%WEB_TITLE%", "</head>", "</body>", '<div id="root">'])
    expect(page).toContain(part);
});

it("asks for JavaScript in both languages", () => {
  expect(page).toMatch(/<p lang="ar" dir="rtl">[^<]+<\/p>\s+<p lang="en">[^<]+<\/p>/u);
});
