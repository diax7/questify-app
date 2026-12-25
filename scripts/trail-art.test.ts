import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lidsApart, problems, SOURCE } from "./trail-art.mjs";

type Spot = Readonly<{ x: number; y: number; width: number; height: number }>;
const GUIDE = join(import.meta.dirname, "../packages/shared/src/design/guide.ts");

describe("the pictures of the product", () => {
  it("are listed for the app and copied for the web as `node scripts/trail-art.mjs` leaves them", () => {
    expect(problems()).toEqual([]);
  });

  it("are each a different picture, under one name", () => {
    const seen = new Map<string, string>();
    const twice: [string | undefined, string][] = [];
    for (const file of readdirSync(SOURCE)) {
      const print = createHash("sha256")
        .update(readFileSync(join(SOURCE, file)))
        .digest("hex");
      if (seen.has(print)) twice.push([seen.get(print), file]);
      seen.set(print, file);
    }
    expect(twice).toEqual([]);
  });

  it("lay the fennec's closed eyes exactly over its open ones", async () => {
    const { GUIDE_LIDS } = (await import(GUIDE)) as { GUIDE_LIDS: Record<string, Spot> };
    const lids = readdirSync(SOURCE).filter((file) => file.startsWith("lids-"));
    expect(lids).toEqual(
      Object.keys(GUIDE_LIDS)
        .map((pose) => `lids-${pose}.webp`)
        .toSorted(),
    );
    for (const [pose, spot] of Object.entries(GUIDE_LIDS)) {
      const { sameShape, apart } = await lidsApart(pose, spot);
      expect(sameShape, pose).toBe(true);
      expect(apart, pose).toBeLessThan(18);
    }
  });
});
