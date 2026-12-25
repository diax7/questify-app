import type { PreviewTeam } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { EventClock } from "#src/lib/agenda-day.ts";
import { teamSession } from "#src/lib/agenda.test-data.ts";
import { newSession, sessionTyped } from "#src/lib/session-form.ts";
import { withSession, type Around } from "#src/lib/session-preview.ts";

const CLOCK: EventClock = {
  zone: "Asia/Riyadh",
  dayStartHour: 4,
  startsAt: "2026-12-23T13:00:00.000Z",
  endsAt: "2026-12-25T20:00:00.000Z",
};
const TEAM = {
  features: [
    { key: "agenda", state: "hidden" },
    { key: "maps", state: "hidden" },
  ],
  sessions: [],
} as unknown as PreviewTeam;
const KINDS: Around["kinds"] = {
  talk: { ar: "محاضرة", en: "Talk" },
  workshop: { ar: "ورشة", en: "Workshop" },
  activity: { ar: "نشاط", en: "Activity" },
};
const saved = teamSession({ registered: 12, registrationOpen: false });
const same = teamSession({ id: "same day", startsAt: "2026-12-24T21:30:00.000Z" });
const other = teamSession({ id: "other day", startsAt: "2026-12-25T15:00:00.000Z" });
const around = (id: string): Around => ({
  sessions: [saved, same, other],
  clock: CLOCK,
  id,
  kinds: KINDS,
});

describe("the agenda on the live phone", () => {
  it("opens the agenda and shows the session among those of its own evening", () => {
    const typed = { ...sessionTyped(saved, CLOCK.zone), titleEn: "New name", points: 20 };
    const team = withSession(TEAM, typed, around(saved.id));
    expect(team.features).toEqual([
      { key: "agenda", state: "on" },
      { key: "maps", state: "hidden" },
    ]);
    expect(team.sessions.map(({ id }) => id)).toEqual(["session", "same day"]);
    expect(team.sessions[0]).toMatchObject({
      titleEn: "New name",
      points: 20,
      registered: 12,
      registrationOpen: false,
    });
  });

  it("leaves out what was long before, so the session is in sight on the phone", () => {
    const evening = ["15:00", "16:00", "17:00", "19:00"].map((time) =>
      teamSession({ id: time, startsAt: `2026-12-24T${time}:00.000Z` }),
    );
    const typed = newSession("2026-12-24T21:00", CLOCK, undefined);
    const team = withSession(TEAM, typed, { ...around("new"), sessions: evening });
    expect(team.sessions.map(({ id }) => id)).toEqual(["new", "17:00", "19:00"]);
  });

  it("calls a new one by its kind until it has a title, and stands without its times", () => {
    const typed = { ...newSession("", CLOCK, undefined), kind: "workshop" } as const;
    expect(withSession(TEAM, typed, around("new")).sessions[0]).toMatchObject({
      id: "new",
      titleAr: "ورشة",
      titleEn: "Workshop",
      startsAt: CLOCK.startsAt,
      endsAt: "2026-12-23T14:00:00.000Z",
      registered: 0,
      seats: null,
    });
  });

  it("asks nothing at the door of a session that is open to everyone", () => {
    const typed = { ...sessionTyped(saved, CLOCK.zone), seats: 5, closesAt: "2026-12-24T17:00" };
    const first = (access: "open" | "registration") =>
      withSession(TEAM, { ...typed, access }, around(saved.id)).sessions[0];
    expect(first("open")).toMatchObject({ seats: null, closesAt: null });
    expect(first("registration")).toMatchObject({
      seats: 5,
      closesAt: "2026-12-24T14:00:00.000Z",
    });
  });
});
