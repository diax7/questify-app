import { runHook } from "#src/testing/run-hook.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const phone: { open: boolean; field: object | undefined } = { open: false, field: undefined };
const bring = vi.fn<(part: object, how: string) => void>();
vi.mock("react-native", () => ({
  TextInput: { State: { currentlyFocusedInput: () => phone.field } },
}));
vi.mock("#src/motion/timing.ts", async () => ({
  beat: (await import("@questify/shared")).EXPEDITION.motion,
}));
vi.mock("#src/platform/use-typing.ts", () => ({ useKeyboard: () => phone.open }));

const { useFieldInView } = await import("#src/components/use-field-in-view.ts");

const field = { name: "school" };
beforeEach(() => {
  vi.useFakeTimers();
  bring.mockClear();
  Object.assign(phone, { open: false, field });
});
afterEach(() => vi.useRealTimers());

const typing = () => useFieldInView(bring);

describe("the field a person types in", () => {
  it("comes into view once the keyboard is open and the page has made its room", async () => {
    const page = await runHook(typing);
    await page.does(() => page.now().onFocus());
    vi.advanceTimersByTime(2000);
    expect(bring).not.toHaveBeenCalled();
    phone.open = true;
    await page.draws();
    vi.advanceTimersByTime(300);
    expect(bring).not.toHaveBeenCalled();
    vi.advanceTimersByTime(700);
    expect(bring.mock.calls).toEqual([[field, "whole"]]);
    await page.leaves();
  });

  it("follows from one field to the next while the keyboard stays open", async () => {
    phone.open = true;
    const page = await runHook(typing);
    await page.does(() => page.now().onFocus());
    vi.advanceTimersByTime(1000);
    const next = { name: "class" };
    phone.field = next;
    await page.does(() => {
      page.now().onBlur();
      page.now().onFocus();
    });
    vi.advanceTimersByTime(1000);
    expect(bring.mock.calls).toEqual([
      [field, "whole"],
      [next, "whole"],
    ]);
    await page.leaves();
  });

  it("stays where it is when the keyboard goes away at once, or no field has it", async () => {
    phone.open = true;
    const page = await runHook(typing);
    await page.does(() => page.now().onFocus());
    phone.open = false;
    await page.draws();
    vi.advanceTimersByTime(2000);
    phone.field = undefined;
    phone.open = true;
    await page.draws();
    vi.advanceTimersByTime(2000);
    expect(bring).not.toHaveBeenCalled();
    await page.leaves();
  });

  it("leaves a page alone whose sheet has the field", async () => {
    phone.open = true;
    const page = await runHook(typing);
    vi.advanceTimersByTime(2000);
    expect(bring).not.toHaveBeenCalled();
    await page.leaves();
  });
});
