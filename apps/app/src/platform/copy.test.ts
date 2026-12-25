import { afterEach, expect, it, vi } from "vitest";
import { copyText } from "#src/platform/copy.web.ts";

afterEach(() => vi.unstubAllGlobals());

it("puts a text in the browser's clipboard, and says so when that refuses or is not there", async () => {
  const writeText = vi.fn(async (_text: string) => undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  expect(await copyText("LAMP-7Q2X")).toBe(true);
  expect(writeText).toHaveBeenCalledExactlyOnceWith("LAMP-7Q2X");
  writeText.mockRejectedValueOnce(new Error("not in front"));
  expect(await copyText("LAMP-7Q2X")).toBe(false);
  vi.stubGlobal("navigator", {});
  expect(await copyText("LAMP-7Q2X")).toBe(false);
});
