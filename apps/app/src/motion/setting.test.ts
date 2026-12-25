import { describe, expect, it, vi } from "vitest";
import { phoneSetting } from "#src/motion/setting.ts";

const settled = () => new Promise((resolve) => setImmediate(resolve));

/** A phone that says "off" and can be switched by the test. */
function switched() {
  const watchers: ((value: boolean) => void)[] = [];
  const setting = phoneSetting(
    async () => false,
    (changed) => void watchers.push(changed),
  );
  return { setting, change: (value: boolean) => watchers.forEach((tell) => tell(value)) };
}

describe("phoneSetting", () => {
  it("asks the phone once, however many screens listen", async () => {
    const read = vi.fn(async () => false);
    const watch = vi.fn();
    const setting = phoneSetting(read, watch);
    expect(read).not.toHaveBeenCalled();
    setting.subscribe(() => undefined);
    setting.subscribe(() => undefined);
    await settled();
    expect(read).toHaveBeenCalledTimes(1);
    expect(watch).toHaveBeenCalledTimes(1);
    expect(setting.value()).toBe(false);
  });

  it("is undefined until the phone has said, then tells every listener once", async () => {
    const setting = phoneSetting(
      async () => true,
      () => undefined,
    );
    const told = vi.fn();
    setting.subscribe(told);
    expect(setting.value()).toBeUndefined();
    await settled();
    expect(setting.value()).toBe(true);
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("follows changes and stops telling a screen that left", async () => {
    const { setting, change } = switched();
    const told = vi.fn();
    const leave = setting.subscribe(told);
    await settled();
    change(true);
    change(true);
    expect(setting.value()).toBe(true);
    expect(told).toHaveBeenCalledTimes(2);
    leave();
    change(false);
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("keeps a change that arrived before the first answer", async () => {
    const { setting, change } = switched();
    setting.subscribe(() => undefined);
    change(true);
    await settled();
    expect(setting.value()).toBe(true);
  });

  it("takes the careful choice when the phone cannot say", async () => {
    const setting = phoneSetting(
      () => Promise.reject(new Error("no answer")),
      () => undefined,
    );
    setting.subscribe(() => undefined);
    await settled();
    expect(setting.value()).toBe(true);
  });
});
