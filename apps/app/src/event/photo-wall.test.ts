import { describe, expect, it } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import { fetchPhotoWall, keptWall, saveOnScreen, wallPhotosOf } from "#src/event/photo-wall-api.ts";
import {
  mySubmissionsOf,
  photoChoicesFor,
  sendSubmission,
  sentAnswer,
  type OwnSubmission,
} from "#src/event/submissions.ts";

const own = (fields: Partial<OwnSubmission>): OwnSubmission => ({
  id: "7",
  questId: "q1",
  status: "approved",
  points: 10,
  text: null,
  reason: null,
  reasonSystem: false,
  resubmit: false,
  kind: "photo",
  onScreen: false,
  ...fields,
});
const sessionAnswering = (answer: AuthedResult) => {
  const seen: unknown[] = [];
  return {
    seen,
    session: {
      request: async (request: unknown) => {
        seen.push(request);
        return answer;
      },
    },
  };
};
const ok = (body: unknown): AuthedResult => ({
  kind: "ok",
  status: 200,
  body,
  headers: new Headers(),
});

const mine = (submission: OwnSubmission, photoWall: boolean) => ({
  submissions: [submission],
  pendingPoints: 0,
  photoWall,
});

/** The photo wall in the app (T-504b): the wall's read, the player's choice at the send and afterwards. */
describe("the photo wall in the app", () => {
  it("keeps only photos with an id and an https URL", () => {
    expect(
      wallPhotosOf({
        photos: [
          { mediaId: "m1", url: "https://bucket.test/a", username: "sara" },
          { mediaId: "m2", url: "file:///etc/passwd" },
          { url: "https://bucket.test/b" },
        ],
      }),
    ).toEqual([{ mediaId: "m1", url: "https://bucket.test/a", username: "sara" }]);
    expect(wallPhotosOf({})).toBeUndefined();
  });

  it("knows the small copy of a photo, and does without one from an older API", () => {
    const photo = { mediaId: "m1", url: "https://bucket.test/a", username: "sara" };
    const small = { ...photo, smallUrl: "https://bucket.test/a-small" };
    const odd = { ...photo, smallUrl: "file:///a-small" };
    expect(wallPhotosOf({ photos: [small, photo, odd] })).toEqual([small, photo, photo]);
  });

  it("keeps a shown photo's link while it has time left, so a new read does not load it again (T-814)", () => {
    const now = Date.parse("2026-11-15T10:00:00Z");
    const before = {
      kind: "photos" as const,
      photos: [
        {
          mediaId: "m1",
          url: "https://api.test/1?e=1",
          username: "sara",
          expiresAt: "2026-11-15T10:01:00Z",
        },
        {
          mediaId: "m2",
          url: "https://api.test/2?e=1",
          username: "omar",
          expiresAt: "2026-11-15T10:00:10Z",
        },
      ],
    };
    const next = {
      kind: "photos" as const,
      photos: [
        {
          mediaId: "m1",
          url: "https://api.test/1?e=2",
          username: "sara",
          expiresAt: "2026-11-15T10:02:00Z",
        },
        {
          mediaId: "m2",
          url: "https://api.test/2?e=2",
          username: "omar",
          expiresAt: "2026-11-15T10:02:00Z",
        },
        {
          mediaId: "m3",
          url: "https://api.test/3?e=2",
          username: "lina",
          expiresAt: "2026-11-15T10:02:00Z",
        },
      ],
    };
    expect(keptWall(before, next, now)).toEqual({
      kind: "photos",
      photos: [before.photos[0], next.photos[1], next.photos[2]],
    });
    expect(keptWall(undefined, next, now)).toBe(next);
    expect(keptWall(before, { kind: "off" }, now)).toEqual({ kind: "off" });
    expect(
      wallPhotosOf({
        photos: [{ mediaId: "m1", url: "https://a.test/x", expiresAt: "2026-11-15T10:02:00Z" }],
      }),
    ).toEqual([
      { mediaId: "m1", url: "https://a.test/x", username: null, expiresAt: "2026-11-15T10:02:00Z" },
    ]);
  });

  it("reads the wall, and a 404 as off", async () => {
    const read = sessionAnswering(ok({ photos: [] }));
    expect(await fetchPhotoWall(read.session, "e1")).toEqual({ kind: "photos", photos: [] });
    const off = sessionAnswering({
      kind: "error",
      status: 404,
      code: "not_found",
      message: null,
      details: {},
      headers: new Headers(),
    });
    expect(await fetchPhotoWall(off.session, "e1")).toEqual({ kind: "off" });
    expect(await fetchPhotoWall(sessionAnswering(ok("x")).session, "e1")).toEqual({
      kind: "failed",
    });
  });

  it("saves the choice with a key on the submission's own path", async () => {
    const save = sessionAnswering(ok({ onScreen: false }));
    expect(await saveOnScreen(save.session, "e1", "7", false)).toBe(true);
    expect(save.seen[0]).toMatchObject({
      method: "PUT",
      path: "/v1/events/e1/submissions/7/on-screen",
      body: { onScreen: false },
    });
  });

  it("sends onScreen only for a photo the player allowed; an older API's answer reads as no wall", async () => {
    const sent = sessionAnswering(ok({}));
    await sendSubmission(sent.session, "q1", "", "k", "p1", true);
    await sendSubmission(sent.session, "q1", "", "k", "p1");
    await sendSubmission(sent.session, "q1", "Hi", "k", null, true);
    expect(sent.seen.map((one) => (one as { body: unknown }).body)).toEqual([
      { photoId: "p1", onScreen: true },
      { photoId: "p1" },
      { text: "Hi" },
    ]);
    expect(mySubmissionsOf({ submissions: [], pendingPoints: 0 })?.photoWall).toBe(false);
  });

  it("offers the choice afterwards for a live photo: withdraw always, allow while the wall runs", () => {
    const ids = (questId: string, list: ReturnType<typeof mine>) =>
      photoChoicesFor(questId, list).map((one) => one.own.id);
    expect(ids("q1", mine(own({ onScreen: true }), false))).toEqual(["7"]);
    expect(ids("q1", mine(own({}), false))).toEqual([]);
    expect(ids("q1", mine(own({}), true))).toEqual(["7"]);
    expect(ids("q1", mine(own({ kind: "text" }), true))).toEqual([]);
    expect(ids("q1", mine(own({ photoGone: true }), true))).toEqual([]);
    expect(ids("q1", mine(own({ status: "rejected" }), true))).toEqual([]);
    expect(ids("q2", mine(own({}), true))).toEqual([]);
  });

  it("keeps an older allowed photo withdrawable after a newer send, numbered oldest first", () => {
    const list = {
      submissions: [
        own({ id: "9" }),
        own({ id: "8", kind: "text" }),
        own({ id: "7", onScreen: true }),
        own({ id: "6" }),
        own({ id: "5", questId: "q2", onScreen: true }),
      ],
      pendingPoints: 0,
      photoWall: false,
    };
    expect(photoChoicesFor("q1", list)).toEqual([{ own: list.submissions[2], number: 2 }]);
    expect(photoChoicesFor("q1", { ...list, photoWall: true })).toEqual([
      { own: list.submissions[0], number: 3 },
      { own: list.submissions[2], number: 2 },
    ]);
  });

  it("shows a player the answer that stands: their latest for the quest, unless it was not taken", () => {
    const latest = own({ id: "9", status: "pending" });
    const list = { ...mine(latest, false), submissions: [latest, own({ id: "8" })] };
    expect(sentAnswer("q1", list)).toBe(latest);
    expect(sentAnswer("q2", list)).toBeNull();
    for (const status of ["rejected", "removed"] as const) {
      const refused = { ...list, submissions: [own({ id: "9", status }), own({ id: "8" })] };
      expect(sentAnswer("q1", refused), status).toBeNull();
    }
  });
});
