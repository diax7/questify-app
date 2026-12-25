import { NOBODY_ANSWERS, newPhone, server } from "#src/testing/outside.ts";
import { answered } from "#src/testing/answers.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { screen } from "#src/testing/screen.ts";
import type { LocalizedText } from "@questify/shared";
import { beforeEach, describe, expect, it } from "vitest";

const { useHomeConfig, usePause } = await import("#src/home/use-home-config.ts");

const CONFIG = "/v1/config";
const PAUSED = { ar: "نعود قريبا", en: "Back soon" };
const says = (maintenance: LocalizedText | null) => {
  const legal = { documents: [{ id: "terms_of_use", version: "0.2" }] };
  server.says[CONFIG] = answered({
    schemaVersion: 1,
    features: {},
    tuning: {},
    legal,
    maintenance,
  });
};

beforeEach(newPhone);

describe("what Questify says to everybody", () => {
  it("is read again when the app is back, so a pause comes and goes", async () => {
    says(null);
    const pause = await runHook(usePause);
    expect(pause.now()).toBeNull();
    says(PAUSED);
    await pause.does(screen.back);
    expect(pause.now()).toEqual(PAUSED);
    says(null);
    await pause.does(screen.back);
    expect(pause.now()).toBeNull();
    await pause.leaves();
  });

  it("is read again with a page that asks for it, never twice at once", async () => {
    says(null);
    const read = await runHook(useHomeConfig);
    await read.does(() => Promise.all([read.now().again(), read.now().again()]));
    expect(server.times(CONFIG)).toBe(2);
    await read.leaves();
  });

  it("stays as it was last read while nobody answers", async () => {
    says(PAUSED);
    const first = await runHook(usePause);
    await first.leaves();
    server.says[CONFIG] = NOBODY_ANSWERS;
    const next = await runHook(usePause);
    expect(next.now()).toEqual(PAUSED);
    await next.leaves();
  });
});
