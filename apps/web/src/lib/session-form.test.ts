import { sessionBodySchema } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { EventClock } from "#src/lib/agenda-day.ts";
import { teamSession } from "#src/lib/agenda.test-data.ts";
import {
  newSession,
  refusedSession,
  sessionAgain,
  sessionBody,
  sessionProblems,
  sessionTyped,
  type SessionTyped,
} from "#src/lib/session-form.ts";

/** An evening in Riyadh, from four in the afternoon to eleven at night. */
const CLOCK: EventClock = {
  zone: "Asia/Riyadh",
  dayStartHour: 4,
  startsAt: "2026-12-24T13:00:00.000Z",
  endsAt: "2026-12-24T20:00:00.000Z",
};
const START = "2026-12-24T18:00";

const typed = (own: Partial<SessionTyped> = {}): SessionTyped => ({
  ...newSession(START, CLOCK, undefined),
  titleEn: "Opening talk",
  ...own,
});
const says = (own: Partial<SessionTyped>) =>
  Object.fromEntries(
    Object.entries(sessionProblems(typed(own), CLOCK)).map(([field, wrong]) => [field, wrong.says]),
  );

describe("a new session", () => {
  it("lasts an hour, or what is left of the event, and stands in the place that was pressed", () => {
    const place = { ar: "القاعة", en: null };
    expect(newSession(START, CLOCK, place)).toMatchObject({
      endsAt: "2026-12-24T19:00",
      placeAr: "القاعة",
      placeEn: "",
    });
    expect(newSession("2026-12-24T22:30", CLOCK, undefined).endsAt).toBe("2026-12-24T23:00");
    expect(newSession("", CLOCK, undefined).endsAt).toBe("");
  });

  it("is sent with nothing where nothing was written", () => {
    const body = sessionBody(typed({ speakers: " Sara \n\nOmar" }), CLOCK.zone);
    expect(sessionBodySchema.safeParse(body).success).toBe(true);
    expect(body).toMatchObject({
      titleAr: null,
      placeAr: null,
      speakers: ["Sara", "Omar"],
      startsAt: "2026-12-24T15:00:00.000Z",
      seats: null,
      questId: null,
      points: 0,
      reminderMinutes: 15,
    });
  });
});

describe("a saved session", () => {
  const saved = teamSession({
    access: "registration",
    seats: 16,
    closesAt: "2026-12-24T14:30:00.000Z",
    walkIns: true,
    points: 15,
    speakers: ["Sara", "Omar"],
    placeEn: "Main hall",
  });

  it("comes back from its form as it was", () => {
    expect(sessionBody(sessionTyped(saved, CLOCK.zone), CLOCK.zone)).toEqual({
      kind: saved.kind,
      titleAr: saved.titleAr,
      titleEn: saved.titleEn,
      descriptionAr: null,
      descriptionEn: null,
      placeAr: null,
      placeEn: "Main hall",
      speakers: ["Sara", "Omar"],
      startsAt: saved.startsAt,
      endsAt: saved.endsAt,
      access: "registration",
      seats: 16,
      closesAt: "2026-12-24T14:30:00.000Z",
      walkIns: true,
      reminderMinutes: 15,
      questId: null,
      points: 15,
    });
  });

  it("asks nothing at the door any more once it is open to everyone", () => {
    const open = { ...sessionTyped(saved, CLOCK.zone), access: "open" } as const;
    expect(sessionBody(open, CLOCK.zone)).toMatchObject({
      access: "open",
      seats: null,
      closesAt: null,
      walkIns: false,
    });
  });

  it("follows itself when it is copied, with its registration closing as long before", () => {
    expect(sessionAgain(saved, CLOCK)).toMatchObject({
      startsAt: "2026-12-24T19:00",
      endsAt: "2026-12-24T20:00",
      closesAt: "2026-12-24T18:30",
      titleEn: saved.titleEn,
    });
    const last = teamSession({
      startsAt: "2026-12-24T19:00:00.000Z",
      endsAt: "2026-12-24T20:00:00.000Z",
    });
    expect(sessionAgain(last, CLOCK).startsAt).toBe("2026-12-24T22:00");
  });
});

describe("what the form finds by itself", () => {
  it("lets a session with one title and its times through", () => {
    expect(says({})).toEqual({});
    expect(says({ access: "registration", seats: 20, points: 50 })).toEqual({});
  });

  it("says that the title is missing beside what is wrong with the times, not instead of it", () => {
    expect(says({ titleEn: " ", startsAt: "", endsAt: "" })).toEqual({
      title: "sessions.issue.title",
      startsAt: "sessions.issue.startsAt",
      endsAt: "sessions.issue.endsAt",
    });
  });

  it.each([
    [{ endsAt: START }, { endsAt: "sessions.issue.endsAtBeforeStart" }],
    [{ startsAt: "2026-12-24T15:00" }, { startsAt: "sessions.issue.outsideEvent" }],
    [{ endsAt: "2026-12-24T23:30" }, { endsAt: "sessions.issue.outsideEvent" }],
    [{ endsAt: "2026-12-25T19:00" }, { endsAt: "sessions.issue.endsAtTooLong" }],
    [
      { startsAt: "2026-12-24T23:00", endsAt: "2026-12-24T23:30" },
      { startsAt: "sessions.issue.outsideEvent" },
    ],
  ])("puts what is wrong with the times under the time it is about: %o", (own, found) => {
    expect(says(own)).toEqual(found);
  });

  it("asks for right numbers, and for the door's only where there is registration", () => {
    const wrong = { seats: 0, points: 1.5, reminderMinutes: 5000, closesAt: "2026-12-24T18:30" };
    expect(says(wrong)).toEqual({ points: "editors.wrong.range" });
    expect(says({ ...wrong, access: "registration" })).toEqual({
      seats: "editors.wrong.range",
      points: "editors.wrong.range",
      reminderMinutes: "editors.wrong.range",
      closesAt: "sessions.issue.closesAt",
    });
  });

  it("counts the speakers and the letters of their names", () => {
    expect(
      says({ speakers: Array.from({ length: 11 }, (_, at) => `Name ${at}`).join("\n") }),
    ).toEqual({ speakers: "sessions.issue.speakers" });
    expect(says({ speakers: "a".repeat(81) })).toEqual({ speakers: "sessions.issue.speakers" });
  });
});

const refusal = (code: string, details: object) => ({ code, details });

describe("what the server refuses", () => {
  it("stands under the field it is about", () => {
    expect(refusedSession(refusal("invalid_session", { issue: "endsAt:before_start" }))).toEqual({
      endsAt: { says: "sessions.issue.endsAtBeforeStart" },
    });
    expect(refusedSession(refusal("invalid_session", { issue: "placeEn" }))).toEqual({
      place: { says: "sessions.issue.placeEn" },
    });
    expect(refusedSession(refusal("session_seats_below", { registered: 12 }))).toEqual({
      seats: { says: "error.sessionSeatsBelow" },
    });
    expect(refusedSession(refusal("session_has_registrations", {}))).toEqual({
      access: { says: "error.sessionHasRegistrations" },
    });
  });

  it("is left to the page when it is about no field", () => {
    expect(refusedSession(refusal("invalid_session", { issue: "session" }))).toBeUndefined();
    expect(refusedSession(refusal("session_limit", {}))).toBeUndefined();
    expect(refusedSession(undefined)).toBeUndefined();
  });
});
