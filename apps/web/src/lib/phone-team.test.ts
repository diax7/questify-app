import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, DEFAULT_TERMS, NO_EVENT_TEXTS } from "@questify/shared";
import { FIRST_READS, LATER_READS, OPEN_READS, firstSource, withLater } from "./phone-team.ts";
import type { PostResult } from "./post-json.ts";

const ok = (body: unknown): PostResult => ({ ok: true, status: 200, body }) as PostResult;
const refused = (body: unknown = undefined): PostResult =>
  ({ ok: false, status: 404, body }) as PostResult;

const EVENT = {
  id: "9a979d74-a3cb-4b69-9f4b-a3538e4f760f",
  joinCode: "LANTERN",
  name: { ar: null, en: "Lantern" },
  kind: "physical",
  venue: { ar: null, en: null },
  venuePin: null,
  timezone: "Asia/Riyadh",
  startsAt: "2027-01-10T14:00:00.000Z",
  endsAt: "2027-01-12T20:00:00.000Z",
};
const SHOP = { pickupMinutes: 30, reservation: true };
const ORGANIZER = "470e43ad-d518-4e52-aa32-91375fcf684d";
const API = `/v1/organizers/${ORGANIZER}/events/${EVENT.id}`;
const ANSWERS: Readonly<Record<string, PostResult>> = {
  "": ok({ event: EVENT }),
  "/quests": ok({ categories: [] }),
  "/rewards": ok({ rewards: [], shop: SHOP }),
  "/features": ok({ features: [] }),
  "/v1/config": ok({}),
  "/v1/translations": ok({ ar: {}, en: {} }),
};

describe("firstSource", () => {
  it("reads the event with Questify's own look where it chose none", () => {
    const source = firstSource(ANSWERS);
    expect(source?.team).toMatchObject({
      event: { id: EVENT.id },
      shop: SHOP,
      look: { terms: DEFAULT_TERMS, texts: NO_EVENT_TEXTS, layout: DEFAULT_LAYOUT },
      sponsors: [],
      maps: [],
      sessions: [],
      streak: null,
    });
  });

  it("needs every one of its reads, and no other", () => {
    expect(Object.keys(ANSWERS).toSorted()).toEqual([...FIRST_READS, ...OPEN_READS].toSorted());
    for (const path of Object.keys(ANSWERS)) {
      const { [path]: gone, ...rest } = ANSWERS;
      expect(firstSource(rest), path).toBeUndefined();
      expect(firstSource({ ...rest, [path]: refused(gone?.body) }), path).toBeUndefined();
      expect(firstSource({ ...rest, [path]: ok({ error: "x" }) }) === undefined, path).toBe(
        !path.startsWith("/v1/"),
      );
    }
  });
});

describe("withLater", () => {
  const source = firstSource(ANSWERS);
  if (source === undefined) throw new Error("the first round is whole");

  it("puts what came into its place", () => {
    const later = withLater(
      source,
      {
        "/sponsors": ok({ sponsors: ["s"] }),
        "/maps": ok({ maps: ["m"] }),
        "/sessions": ok({ sessions: ["a"] }),
        "/streak": ok({
          streak: {
            enabled: true,
            multiDay: true,
            bonusPoints: 20,
            closedWeekdays: [],
            closedDays: [],
            today: "2030-11-02",
          },
        }),
        "/rank-prizes": ok({ rankPrizes: true, prizes: ["p"] }),
      },
      API,
    );
    expect(later.team).toMatchObject({
      sponsors: ["s"],
      maps: ["m"],
      sessions: ["a"],
      streak: { enabled: true, bonusPoints: 20 },
      rankPrizes: ["p"],
    });
  });

  it("promises no prize for a place while the ranking gives none", () => {
    const answers = { "/rank-prizes": ok({ rankPrizes: false, prizes: ["p"] }) };
    expect(withLater(source, answers, API).team.rankPrizes).toEqual([]);
  });

  it("knows who runs the event for its official rules, among all a person works for", () => {
    const text = { ar: null, en: "Be kind" };
    const answers = (organizers: readonly string[]) => ({
      "/rank-prizes": ok({ rankPrizes: false, prizes: [], rules: text }),
      "/v1/staff/me": ok({
        memberships: organizers.map((organizerId) => ({
          organizerId,
          organizerName: `Name of ${organizerId}`,
        })),
      }),
    });
    expect(withLater(source, answers([EVENT.id, "other", ORGANIZER]), API).team.rules).toEqual({
      organizer: `Name of ${ORGANIZER}`,
      text,
    });
    expect(withLater(source, answers(["other"]), API).team.rules).toBeUndefined();
  });

  it("leaves the place of a read that did not come empty, and the rest as it was", () => {
    const later = withLater(
      source,
      Object.fromEntries(LATER_READS.map((path) => [path, refused()])),
      API,
    );
    expect(later).toEqual(source);
  });
});
