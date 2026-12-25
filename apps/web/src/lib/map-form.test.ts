import { mapBodySchema } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  NEW_MAP,
  mapBody,
  mapInAnswer,
  mapProblems,
  mapTyped,
  refusedMap,
} from "#src/lib/map-form.ts";
import { teamMap } from "#src/lib/maps.test-data.ts";

const IMAGE = "44444444-4444-4444-8444-444444444444";

const refusal = (code: string, details = {}) =>
  refusedMap({ error: { code, message: { ar: "", en: "" } }, code, details });

describe("the form of a map", () => {
  it("needs a name in one language, and sends its picture with it", () => {
    expect(mapProblems(NEW_MAP)).toEqual({ name: { says: "maps.issue.name" } });
    const typed = { nameAr: "", nameEn: " Floor 1 ", image: IMAGE };
    expect(mapProblems(typed)).toEqual({});
    expect(mapBody(typed)).toEqual({ nameAr: null, nameEn: "Floor 1", image: IMAGE });
    expect(mapBodySchema.safeParse(mapBody(typed)).success).toBe(true);
  });

  it("holds a saved map as it is", () => {
    const image = { id: IMAGE, width: 1600, height: 1200 };
    expect(mapTyped(teamMap({ nameEn: null, image }))).toEqual({
      nameAr: "السوق",
      nameEn: "",
      image: IMAGE,
    });
  });

  it("puts what the server refused under its field", () => {
    expect(refusal("invalid_map", { issue: "nameAr" })).toEqual({
      name: { says: "maps.issue.nameAr" },
    });
    expect(refusal("image_unknown", { field: "image" })).toEqual({
      image: { says: "design.pictureMissing" },
    });
    expect(refusal("map_limit")).toBeUndefined();
  });

  it("finds the map in the server's answer", () => {
    const map = teamMap({ id: IMAGE });
    expect(mapInAnswer(map)).toEqual(map);
    expect(mapInAnswer({ pinsLost: 3 })).toBeUndefined();
    expect(mapInAnswer(undefined)).toBeUndefined();
  });
});
