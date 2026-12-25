import { describe, expect, it } from "vitest";
import { readRequests } from "#src/lib/join-requests.ts";

const asked = (enrollmentId: string, status: "pending" | "declined") => ({
  enrollmentId,
  username: "sara_88",
  avatar: "fox",
  status,
  waitlisted: false,
  requestedAt: "2030-01-01T10:00:00Z",
});

describe("the join requests that wait", () => {
  it("are listed by the enrollment that is decided, with how many wait in all", () => {
    const page = readRequests({
      requests: [asked("a", "pending"), asked("b", "pending")],
      pending: 7,
      nextCursor: "b",
    });
    expect(page?.rows.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(page?.next).toBe("b");
    expect(page?.extra).toEqual({ pending: 7 });
  });

  it("say what each of them wears, and no frame where an older API names none", () => {
    const page = readRequests({
      requests: [
        { ...asked("a", "pending"), avatar: "horse", frame: "frame-07" },
        asked("b", "pending"),
      ],
      pending: 2,
      nextCursor: null,
    });
    expect(page?.rows.map(({ avatar, frame }) => [avatar, frame])).toEqual([
      ["horse", "frame-07"],
      ["fox", null],
    ]);
  });

  it("end where the declined ones begin", () => {
    const page = readRequests({
      requests: [asked("a", "pending"), asked("b", "declined")],
      pending: 1,
      nextCursor: "b",
    });
    expect(page?.rows.map(({ id }) => id)).toEqual(["a"]);
    expect(page?.next).toBeNull();
  });

  it("are nothing in an answer of another shape", () => {
    expect(readRequests({ pending: 3 })).toBeUndefined();
    expect(readRequests(null)).toBeUndefined();
  });
});
