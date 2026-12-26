import { expect, it } from "vitest";
import { common } from "#src/operator/answers.ts";

const WORDS = { ar: "انتهت الدعوة", en: "This invitation has expired" };

it("takes a server that failed without a word for one out of reach, and shows every other no", () => {
  const error = (status: number, message: typeof WORDS | null) =>
    common({
      kind: "error",
      status,
      code: "unknown_error",
      message,
      details: {},
      headers: new Headers(),
    });
  expect(error(502, null)).toEqual({ kind: "network" });
  expect(error(503, WORDS)).toMatchObject({ kind: "refused", message: WORDS });
  expect(error(410, null)).toMatchObject({ kind: "refused", message: null });
  expect(common({ kind: "network" })).toEqual({ kind: "network" });
  expect(common({ kind: "signed_out" })).toEqual({ kind: "signed_out" });
});
