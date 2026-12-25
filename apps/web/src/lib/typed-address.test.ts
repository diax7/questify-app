import { describe, expect, it } from "vitest";
import {
  afterAddress,
  afterSending,
  startWith,
  type TypedAddress,
} from "#src/lib/typed-address.ts";

const typed = (box: TypedAddress, text: string): TypedAddress => ({ ...box, text });

describe("a search box whose text stands in the address", () => {
  it("starts with what the address says", () => {
    expect(startWith("lantern").text).toBe("lantern");
  });

  it("keeps the letters typed while its own words were on their way to the address", () => {
    const sent = afterSending(typed(startWith(""), "lan"), "lan");
    const more = typed(sent, "lant");
    expect(afterAddress(more, "lan")).toEqual({ text: "lant", address: "lan", sent: [] });
  });

  it("knows each of its own words when several are on their way", () => {
    const both = afterSending(afterSending(typed(startWith(""), "lantern"), "lan"), "lantern");
    const first = afterAddress(both, "lan");
    expect(first).toEqual({ text: "lantern", address: "lan", sent: ["lantern"] });
    expect(afterAddress(first, "lantern").text).toBe("lantern");
  });

  it("knows the newest of them when the page never heard of the ones before", () => {
    const both = afterSending(afterSending(typed(startWith(""), "lanterns"), "lan"), "lantern");
    expect(afterAddress(both, "lantern")).toEqual({
      text: "lanterns",
      address: "lantern",
      sent: [],
    });
  });

  it("follows an address that was changed another way, by Back or by a link", () => {
    const box = afterAddress(afterSending(typed(startWith(""), "lan"), "lan"), "lan");
    expect(afterAddress(box, "")).toEqual(startWith(""));
    expect(afterAddress(afterSending(box, "lant"), "market")).toEqual(startWith("market"));
  });
});
