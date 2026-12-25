import { describe, expect, it } from "vitest";
import { undecided } from "#src/api/undecided.ts";

describe("whether an answer leaves open what became of a call", () => {
  it.each([
    [500, "internal_error"],
    [502, "unknown_error"],
    [503, "maintenance"],
    // Said on the way to the server.
    [408, "timeout"],
    [425, "too_early"],
    [429, "too_many_requests"],
    [403, "unknown_error"],
    // Said by a door every call has to pass.
    [426, "update_required"],
    [403, "legal_acceptance_required"],
    [404, "event_unavailable"],
    // The first try is still running.
    [409, "request_in_progress"],
  ])("%i %s does", (status, code) => {
    expect(undecided({ status, code })).toBe(true);
  });

  it.each([
    [409, "desk_busy"],
    [409, "over_cap"],
    [403, "not_operator"],
    [404, "not_found"],
    [422, "invalid_body"],
  ])("%i %s is the answer", (status, code) => {
    expect(undecided({ status, code })).toBe(false);
  });
});
