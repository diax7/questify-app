import { MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { problemOf } from "#src/api/problem.ts";

const headers = new Headers();
const failure = { kind: "error", status: 502, code: "unknown", details: {}, headers } as const;

describe("what a press that did not go through says", () => {
  it("uses the API's own words", () => {
    const message = { ar: "رسالة", en: "Message" };
    expect(problemOf({ ...failure, message })).toBe(message);
  });

  it("says that nothing was reached, and that the session ended", () => {
    expect(problemOf({ kind: "network" })).toBe(MESSAGES["signIn.offline"]);
    expect(problemOf({ kind: "signed_out" })).toBe(MESSAGES["signIn.sessionEnded"]);
  });

  it("is never silent, without a message or with an answer nobody can read", () => {
    expect(problemOf({ ...failure, message: null })).toBe(MESSAGES["error.generic"]);
    expect(problemOf({ kind: "ok", status: 200, body: {}, headers })).toBe(
      MESSAGES["error.generic"],
    );
  });
});
