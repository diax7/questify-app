import { describe, expect, it } from "vitest";
import { waitIn, waitOf, withoutWait } from "#src/lib/retry-after.ts";

const answer = (body: string | null, header?: string): Response =>
  new Response(body, {
    status: 429,
    ...(header === undefined ? {} : { headers: { "retry-after": header } }),
  });
const named = (seconds: unknown) => JSON.stringify({ details: { retryAfterSeconds: seconds } });

describe("the wait an answer asks for", () => {
  it.each([
    ["what the body names, in whole seconds", answer(named(41.2)), 42],
    ["the body before the header", answer(named(30), "600"), 30],
    ["the header when the body names none", answer("{}", "90"), 90],
    ["the header of an answer that is no text of ours", answer("<html>", "12"), 12],
    ["no time when neither names one", answer("{}"), null],
    ["no time for an empty answer", answer(null), null],
    ["no time for a wait that is over", answer(named(0)), null],
    ["no time for a negative wait", answer(named(-5)), null],
    ["no time for a header that names a date", answer("{}", "Wed, 21 Oct 2026 07:28:00 GMT"), null],
  ])("reads %s", async (_name, response, seconds) => {
    expect(await waitOf(response)).toBe(seconds);
  });
});

describe("a refusal beside a button that counts its wait down", () => {
  const refusal = {
    code: "too_many_attempts",
    details: { retryAfterSeconds: 90, attemptsLeft: 2 },
  };

  it("names the wait to the button and keeps it out of the words", () => {
    expect(waitIn(refusal)).toBe(90);
    expect(withoutWait(refusal)).toEqual({ code: "too_many_attempts", details: {} });
  });

  it.each([
    ["another refusal", { code: "wrong_code_or_password", details: { attemptsLeft: 2 } }],
    ["one without details", { code: "busy" }],
    ["no answer at all", undefined],
  ])("leaves %s as it came", (_name, body) => {
    expect(waitIn(body)).toBeNull();
    expect(withoutWait(body)).toBe(body);
  });
});
