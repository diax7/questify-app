import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { joinList } from "./list";

const REPO = join(import.meta.dirname, "../../../..");

/** The files of the app's and the web's screens, by their path in the repository. */
const screenFiles = ["apps/app/app", "apps/app/src", "apps/web/src"].flatMap((folder) =>
  readdirSync(join(REPO, folder), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    .map((file) => `${folder}/${file}`),
);

describe("joinList", () => {
  it("parts the items with the language's own comma", () => {
    expect(joinList(["الدمام", "جدة", "أبها"], "ar")).toBe("الدمام، جدة، أبها");
    expect(joinList(["Dammam", "Jeddah", "Abha"], "en")).toBe("Dammam, Jeddah, Abha");
  });

  it("chooses the comma by the screen's language, whatever the items are written in", () => {
    expect(joinList(["Riyadh", "جدة"], "ar")).toBe("Riyadh، جدة");
    expect(joinList(["Riyadh", "جدة"], "en")).toBe("Riyadh, جدة");
  });

  it("gives one item as it is, and nothing for none", () => {
    expect(joinList(["Riyadh"], "ar")).toBe("Riyadh");
    expect(joinList([], "en")).toBe("");
  });

  it("is how every screen joins a list: a comma typed by hand is wrong in the other language", () => {
    const byHand = screenFiles.filter((file) =>
      /\.join\(\s*["'`](?:, |، ?)["'`]\s*\)|["'`]، ["'`]/.test(
        readFileSync(join(REPO, file), "utf8"),
      ),
    );
    // The facts of a phone are Latin in both languages: "Questify 1.4.0, iPhone 15 Pro, iOS 18.1".
    expect(byHand).toEqual(["apps/app/src/help/device.ts"]);
  });
});
