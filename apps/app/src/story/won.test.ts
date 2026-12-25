import { describe, expect, it } from "vitest";
import { wonWithPlace } from "#src/story/won.ts";

const prize = (source: "shop" | "rank", status: string, name: string) =>
  ({ kind: "physical", name: { ar: name, en: name }, source, status }) as Parameters<
    typeof wonWithPlace
  >[0][number];

describe("wonWithPlace", () => {
  it("is the prize of the place, whether it waits at the desk or was handed over", () => {
    for (const status of ["reserved", "delivered", "handed_over"])
      expect(
        wonWithPlace([prize("shop", "handed_over", "Mug"), prize("rank", status, "Oud")])?.name.en,
      ).toBe("Oud");
  });

  it("is nothing for things that were bought, and for a prize that was not collected in time", () => {
    expect(wonWithPlace([])).toBeNull();
    expect(wonWithPlace([prize("shop", "handed_over", "Mug")])).toBeNull();
    expect(wonWithPlace([prize("rank", "expired", "Oud")])).toBeNull();
    expect(wonWithPlace([prize("rank", "cancelled", "Oud")])).toBeNull();
  });
});
