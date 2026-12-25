import { describe, expect, it } from "vitest";
import { guestLines, linesToFix, readGuests } from "#src/lib/guests.ts";

describe("the guest list", () => {
  it("is read from the server's answer and from nothing else", () => {
    const body = { total: 1, guests: [{ id: "g", kind: "email", value: "s•••@a.sa", tag: null }] };
    expect(readGuests(body)).toBe(body);
    expect(readGuests({ total: 1 })).toBeUndefined();
    expect(readGuests(null)).toBeUndefined();
  });

  it("takes a guest in each line of what was pasted, whatever ends the lines", () => {
    expect(guestLines("a\r\n\r\nb\rc\n\n  \n")).toEqual(["a", "b", "c"]);
    expect(guestLines("")).toEqual([]);
  });

  it("keeps only the lines to write again, whole, though the server names their beginning", () => {
    const long = `${"x".repeat(80)}@`;
    const added = {
      added: 1,
      existing: 0,
      tagged: 0,
      invalid: [
        { line: 2, text: long.slice(0, 60) },
        { line: 3, text: "123" },
      ],
    };
    expect(linesToFix(["sara@example.com", long, "123"], added)).toBe(`${long}\n123`);
    expect(linesToFix([], added)).toBe(`${long.slice(0, 60)}\n123`);
  });
});
