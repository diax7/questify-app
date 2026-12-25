import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { typedDigits } from "#src/lib/typed-digits.ts";

const SRC = join(__dirname, "..");

/** A box as far as typing in it goes: its text, and where the caret is. */
function box(value: string, caret: number) {
  const typed = {
    value,
    selectionStart: caret,
    selectionEnd: caret,
    setSelectionRange: (start: number, end: number) => {
      typed.selectionStart = start;
      typed.selectionEnd = end;
    },
  };
  return typed;
}

describe("what is typed in a box of numbers", () => {
  it("is in Western digits, with the caret where it was", () => {
    const typed = box("1٥٢00", 3);
    expect(typedDigits(typed as unknown as HTMLInputElement)).toBe("15200");
    expect(typed).toMatchObject({ value: "15200", selectionStart: 3, selectionEnd: 3 });
  });

  it("is left alone when there is nothing to put right", () => {
    const typed = box("100", 1);
    typed.setSelectionRange = () => {
      throw new Error("the caret was moved");
    };
    expect(typedDigits(typed as unknown as HTMLInputElement)).toBe("100");
  });

  it("is never typed in a number input, which takes no digit of an Arabic keyboard", () => {
    const refusing = readdirSync(SRC, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile() && /(?<!\.test)\.tsx$/.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name))
      .filter((path) => /^\s*type="number"/m.test(readFileSync(path, "utf8")));
    expect(refusing, 'Say `inputMode="numeric"` on `Input` (`ui/Field.tsx`) instead.').toEqual([]);
  });
});
