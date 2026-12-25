import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..");
const textOf = (file: string): string => readFileSync(join(SRC, file), "utf8");

const PLAYER = textOf("auth/player.tsx");
const KEYS = /PLAYER_KEYS = \[([^\]]*)\]/u.exec(PLAYER)?.[1] ?? "";
const CLEARS = /function clearPlayerKeys\(\)[^{]*\{(.*?)\n\}/su.exec(PLAYER)?.[1] ?? "";

/** Each file that keeps something of an event for its player, and the key it stands under. */
const KEPT = readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /(?<!\.test)\.tsx?$/u.test(entry.name))
  .map((entry) => relative(SRC, join(entry.parentPath, entry.name)))
  .flatMap((file) => {
    const key = /keptPerEvent<.*?>\(\s*(\w+_KEY)\b/su.exec(textOf(file))?.[1];
    return key === undefined ? [] : [{ file, key }];
  });

describe("what a phone keeps of an event for its player", () => {
  it("is known to this test", () => {
    const files = KEPT.map(({ file }) => file);
    expect(files).toEqual(expect.arrayContaining(["climb/place-memory.ts", "event/told-cards.ts"]));
  });

  it.each(KEPT)(
    "goes when they sign out, from the phone and from the screen: $file",
    ({ file, key }) => {
      const line = PLAYER.split("import ").find((one) => one.includes(`"#src/${file}"`));
      const empty = /\bempty\w+/u.exec(line ?? "")?.[0];
      expect(KEYS).toContain(key);
      expect(empty).toBeDefined();
      expect(CLEARS).toContain(`${empty}();`);
    },
  );

  it("holds also for the events whose winners they wait for", () => {
    expect(KEYS).toContain("FINALES_KEY");
  });
});
