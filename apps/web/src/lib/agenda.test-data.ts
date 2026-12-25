import type { TeamSession } from "@questify/shared";

/** A session as the server lists it for the team, for the agenda's tests. */
export const teamSession = (own: Partial<TeamSession> = {}): TeamSession => ({
  id: "session",
  kind: "talk",
  titleAr: "حكاية الوادي",
  titleEn: "Story of the wadi",
  descriptionAr: null,
  descriptionEn: null,
  placeAr: null,
  placeEn: null,
  speakers: [],
  startsAt: "2026-12-24T15:00:00.000Z",
  endsAt: "2026-12-24T16:00:00.000Z",
  access: "open",
  seats: null,
  closesAt: null,
  registrationOpen: true,
  walkIns: false,
  reminderMinutes: 15,
  questId: null,
  points: 0,
  registered: 0,
  attended: 0,
  walkInCount: 0,
  noShows: 0,
  ...own,
});
