import {
  DEFAULT_TERMS,
  MESSAGES,
  createTranslator,
  type EventRecap,
  type Language,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import { fetchRecap, recapAnswer } from "#src/event/recap-api.ts";
import type { Home } from "#src/event/home-api.ts";
import { recapOffered, recapShareText } from "#src/event/recap.ts";
import { withWords } from "#src/i18n/words.ts";

const translate = createTranslator(MESSAGES);
const tIn = (language: Language) =>
  withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language);

const EVENT_ID = "3f8c1d7e-2b4a-4c9d-8e1f-0a5b6c7d8e9f";

const RECAP: EventRecap = {
  event: {
    id: EVENT_ID,
    name: { ar: "ملتقى نجد", en: "Najd Meetup" },
    date: "2030-11-01",
    city: { ar: "الرياض", en: "Riyadh" },
  },
  rank: { state: "final", value: 3 },
  questsDone: 7,
  souvenirs: [
    {
      id: "item-1",
      kind: "frame",
      name: { ar: "إطار 1", en: "Frame 1" },
      visualKey: "frame-01",
      presentedBy: null,
    },
  ],
};

describe("recapShareText", () => {
  it("is one fixed line naming the event, with no link", () => {
    expect(recapShareText(RECAP, "en", tIn("en"))).toBe("My story from Najd Meetup");
    expect(recapShareText(RECAP, "ar", tIn("ar"))).toBe("قصتي في ملتقى نجد");
  });
});

const home = (statusNow: string, standing: Home["standing"], rehearsal = false) => ({
  event: { statusNow, rehearsal } as Home["event"],
  standing,
});

describe("recapOffered", () => {
  const active = {
    status: "active",
    score: 1,
    balance: 1,
    pendingPoints: 0,
    questsDone: 1,
    questsTotal: 2,
  } as const;

  it("is offered to an active member once the event ended or was archived", () => {
    expect(recapOffered(home("ended", active))).toBe(true);
    expect(recapOffered(home("archived", active))).toBe(true);
  });

  it("is not offered before the end", () => {
    for (const status of ["draft", "scheduled", "live"]) {
      expect(recapOffered(home(status, active))).toBe(false);
    }
  });

  it("is not offered to a member who is waiting or was declined", () => {
    expect(recapOffered(home("ended", { status: "pending", waitlisted: false }))).toBe(false);
    expect(recapOffered(home("ended", { status: "declined" }))).toBe(false);
  });

  it("is not offered to a rehearsal account", () => {
    expect(recapOffered(home("ended", active, true))).toBe(false);
  });
});

const headers = new Headers();
const ok = (body: unknown): AuthedResult => ({ kind: "ok", status: 200, body, headers });
const refused = (status: number, code: string): AuthedResult => ({
  kind: "error",
  status,
  code,
  message: null,
  details: {},
  headers,
});

describe("recapAnswer", () => {
  it("reads the recap", () => {
    expect(recapAnswer(ok(RECAP))).toEqual({ kind: "recap", recap: RECAP });
  });

  it("reads a pending and an unranked rank", () => {
    const pending = { ...RECAP, rank: { state: "pending", value: null } };
    expect(recapAnswer(ok(pending))).toEqual({ kind: "recap", recap: pending });
    const unranked = { ...RECAP, rank: { state: "unranked", value: null } };
    expect(recapAnswer(ok(unranked))).toEqual({ kind: "recap", recap: unranked });
  });

  it("reads a 404 as gone and a 409 not_ended as not ended", () => {
    expect(recapAnswer(refused(404, "not_found"))).toEqual({ kind: "gone" });
    expect(recapAnswer(refused(409, "not_ended"))).toEqual({ kind: "not_ended" });
  });

  it("reads any other refusal, and an answer of another shape, as a failure to load", () => {
    expect(recapAnswer(refused(409, "something_else"))).toEqual({ kind: "network" });
    expect(recapAnswer(refused(500, "internal"))).toEqual({ kind: "network" });
    expect(recapAnswer(refused(429, "too_many_attempts"))).toEqual({ kind: "network" });
    expect(recapAnswer(ok({ ...RECAP, questsDone: -1 }))).toEqual({ kind: "network" });
    expect(recapAnswer(ok({ ...RECAP, rank: { state: "final", value: null } }))).toEqual({
      kind: "network",
    });
    expect(recapAnswer(ok("<html>"))).toEqual({ kind: "network" });
  });

  it("passes a lost connection and a signed-out session through", () => {
    expect(recapAnswer({ kind: "network" })).toEqual({ kind: "network" });
    expect(recapAnswer({ kind: "signed_out" })).toEqual({ kind: "signed_out" });
  });
});

describe("fetchRecap", () => {
  it("asks the event's recap route", async () => {
    const calls: unknown[] = [];
    const session = {
      request: async (request: unknown) => {
        calls.push(request);
        return ok(RECAP);
      },
    };
    expect(await fetchRecap(session, EVENT_ID)).toEqual({ kind: "recap", recap: RECAP });
    expect(calls).toEqual([{ method: "GET", path: `/v1/events/${EVENT_ID}/recap` }]);
  });
});
