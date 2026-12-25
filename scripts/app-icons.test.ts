import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FAVICON, problems } from "./app-icons.mjs";

const ROOT = join(import.meta.dirname, "..");

describe("the icons of the product", () => {
  it("have the size and the transparency the stores and the phones ask for", async () => {
    expect(await problems()).toEqual([]);
  });

  it("are one picture in the app and on the web", () => {
    const [app, web] = ["apps/app/assets/trail/mark.png", "apps/web/public/art/mark.png"].map(
      (file) => readFileSync(join(ROOT, file)),
    );
    expect(app?.equals(web ?? Buffer.alloc(0))).toBe(true);
  });

  it("give a browser tab its three sizes", () => {
    const file = readFileSync(join(ROOT, FAVICON));
    const sizes = Array.from({ length: file.readUInt16LE(4) }, (_, index) =>
      file.readUInt8(6 + index * 16),
    );
    expect(sizes).toEqual([16, 32, 48]);
  });
});
