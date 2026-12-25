import { EMPTY_EQUIPMENT, profilePatchSchema } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { Me } from "#src/auth/player-state.ts";
import { fitted, isSaved, unsavedOf } from "#src/screens/locker-draft.ts";

const me: Me = {
  id: "player",
  username: "Noura",
  avatar: "fox",
  equipment: EMPTY_EQUIPMENT,
  identifiers: { email: null, phone: null },
  legal: { toAccept: [], guidelinesAccepted: false },
  questify: undefined,
};
const oryx = { id: "oryx", kind: "character", name: { ar: "", en: "" }, visualKey: null } as const;

describe("one more thing tried on", () => {
  it("leaves a frame and a title on while earned and starter characters change places", () => {
    const titled = fitted(fitted({ characterId: "guide" }, { frameId: "brass" }), {
      titleId: "star",
    });
    const look = fitted(titled, { avatar: "owl" });
    expect(look).toEqual({ avatar: "owl", frameId: "brass", titleId: "star" });
    expect(profilePatchSchema.safeParse(look).success).toBe(true);
    expect(fitted(look, { characterId: "guide" })).toEqual(titled);
  });
});

describe("what of a change is still to be saved", () => {
  it("is only what the player does not wear yet", () => {
    expect(unsavedOf(me, { avatar: "fox", frameId: "brass" })).toEqual({ frameId: "brass" });
    expect(isSaved(me, { avatar: "fox", frameId: null })).toBe(true);
    const own = { ...me, equipment: { ...EMPTY_EQUIPMENT, character: oryx } };
    expect(isSaved(own, { characterId: "oryx" })).toBe(true);
    // Their starter portrait is behind the character they earned: to show it is a change.
    expect(unsavedOf(own, { avatar: "fox" })).toEqual({ avatar: "fox" });
  });

  it("knows a name however it was typed", () => {
    expect(isSaved(me, { username: " Noura " })).toBe(true);
    expect(isSaved(me, { username: "noura" })).toBe(false);
    expect(isSaved(me, { username: "" })).toBe(false);
  });
});
