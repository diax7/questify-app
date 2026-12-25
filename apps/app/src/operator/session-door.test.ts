import { describe, expect, it, vi } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import {
  checkInPlayer,
  doorFor,
  doorResultOf,
  doorTime,
  fetchDoorSessions,
  firstDoor,
  justIn,
  type DoorSession,
} from "#src/operator/session-door.ts";
import { SCAN_LIMIT_MS } from "#src/operator/station-flow.ts";

const ID = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
const headers = new Headers();
const ok = (body: unknown): AuthedResult => ({ kind: "ok", status: 200, body, headers });
const error = (code: string, status = 403): AuthedResult => ({
  kind: "error",
  status,
  code,
  message: null,
  details: {},
  headers,
});
const requester = (answer: AuthedResult) => ({
  request: vi.fn(async (_request: unknown) => answer),
});
const player = { username: "sara", avatar: "fox" };
const SARA = { ...player, fullName: null };
const refusedFor = (reason: string) => doorResultOf({ result: "refused", reason, player })?.message;

describe("doorTime", () => {
  it("is the clock of the event's own city, also past midnight", () => {
    const late = { startsAt: "2026-12-24T20:30:00.000Z", endsAt: "2026-12-24T22:15:00.000Z" };
    expect(doorTime(late, "Asia/Riyadh")).toBe("23:30–01:15");
    expect(doorTime(late, "Asia/Dubai")).toBe("00:30–02:15");
  });
});

describe("doorResultOf", () => {
  it("shows each outcome in its colour with who was scanned", () => {
    const cases = [
      ["checked_in", "green", "door.checkedIn"],
      ["already", "orange", "door.already"],
      ["not_registered", "red", "door.notRegistered"],
      ["too_early", "red", "door.tooEarly"],
      ["ended", "red", "door.ended"],
    ] as const;
    for (const [result, color, message] of cases) {
      expect(doorResultOf({ result, walkIn: false, player })).toEqual({
        color,
        message,
        player: SARA,
        points: 0,
      });
    }
  });

  it("carries the session's points on a check-in and a repeat scan (T-505b)", () => {
    expect(doorResultOf({ result: "checked_in", points: 50, player })?.points).toBe(50);
    expect(doorResultOf({ result: "already", points: 0, player })?.points).toBe(0);
  });

  it("says a walk-in in its own words, and only for a check-in", () => {
    expect(doorResultOf({ result: "checked_in", walkIn: true, player })?.message).toBe(
      "door.walkIn",
    );
    expect(doorResultOf({ result: "already", walkIn: true, player })?.message).toBe("door.already");
  });

  it("shows a refusal in red, with the code's own words for a code that cannot be read", () => {
    expect(doorResultOf({ result: "refused", reason: "invalid_code", player: null })).toEqual({
      color: "red",
      message: "door.invalid",
      player: null,
      points: 0,
    });
    expect(doorResultOf({ result: "refused" })?.message).toBe("door.refused");
  });

  it.each([
    ["old_code", "operator.red.oldCode"],
    ["not_in_event", "operator.red.notInEvent"],
    ["enrollment_inactive", "operator.red.enrollmentInactive"],
    ["self_scan", "operator.red.selfScan"],
    ["ability_off", "operator.red.abilityOff"],
    ["something_new", "door.refused"],
  ])("says why not: %s, in the words the station uses", (reason, message) => {
    expect(refusedFor(reason)).toBe(message);
  });

  it("gives a closed event and a switched-off agenda their own words (T-505b)", () => {
    expect(refusedFor("event_not_live")).toBe("door.notLive");
    expect(refusedFor("feature_off")).toBe("door.agendaOff");
  });

  it("carries the full name the event shows its staff (T-615)", () => {
    const answer = { result: "checked_in", points: 0 };
    const named = (fullName: string | null) => ({ ...answer, player: { ...player, fullName } });
    expect(doorResultOf(named("Sara Ali"))?.player?.fullName).toBe("Sara Ali");
    expect(doorResultOf(named(null))?.player?.fullName).toBeNull();
    expect(doorResultOf({ ...answer, player })?.player?.fullName).toBeNull();
  });

  it("shows the face of who was scanned, and none for a server that sends no picture yet", () => {
    expect(doorResultOf({ result: "already", player })?.player).toEqual(SARA);
    const plain = { result: "already", player: { username: "sara" } };
    expect(doorResultOf(plain)?.player).toEqual({ username: "sara", avatar: "", fullName: null });
  });

  it("does not guess at an answer it does not know", () => {
    expect(doorResultOf({ result: "maybe" })).toBeNull();
    expect(doorResultOf({ nothing: true })).toBeNull();
    expect(doorResultOf(undefined)).toBeNull();
  });
});

describe("doorFor", () => {
  const [clay, choir] = [{ id: "clay" }, { id: "choir" }] as unknown as DoorSession[];

  it("takes the only session there is, and none among several", () => {
    expect(doorFor([clay!], undefined)).toBe(clay);
    expect(doorFor([clay!, choir!], undefined)).toBeUndefined();
    expect(doorFor([], undefined)).toBeUndefined();
  });

  it("takes the one that was opened, and never another one when that is over", () => {
    expect(doorFor([clay!, choir!], "choir")).toBe(choir);
    expect(doorFor([clay!], "choir")).toBeUndefined();
  });
});

describe("firstDoor", () => {
  const [clay, choir] = [{ id: "clay" }, { id: "choir" }] as unknown as DoorSession[];

  it("stands at the door that was tapped before the list is read anew", () => {
    expect(firstDoor(null, [clay!, choir!], "choir")).toBe(choir);
    expect(firstDoor(null, [], "choir")).toBeUndefined();
  });

  it("waits for the fresh list before it takes the only one there is", () => {
    expect(firstDoor(null, [clay!], undefined)).toBeUndefined();
    expect(firstDoor([clay!], [], undefined)).toBe(clay);
  });

  it("goes by the fresh list as soon as there is one", () => {
    expect(firstDoor([clay!], [clay!, choir!], "choir")).toBeUndefined();
    expect(firstDoor([], [clay!], "clay")).toBeUndefined();
  });
});

const came = (result: string) => doorResultOf({ result, points: 20, player })!;

describe("justIn", () => {
  it("reads a repeat after a lost answer as the check-in it was, and nothing else", () => {
    expect(justIn(came("already"))).toEqual(came("checked_in"));
    for (const result of ["checked_in", "not_registered", "ended"]) {
      expect(justIn(came(result))).toEqual(came(result));
    }
  });
});

describe("fetchDoorSessions", () => {
  const row = {
    id: ID,
    kind: "workshop",
    title: { ar: null, en: "Clay" },
    startsAt: "2030-11-01T07:00:00.000Z",
    endsAt: "2030-11-01T08:00:00.000Z",
    access: "registration",
    walkIns: true,
    points: 0,
  };

  it("reads the sessions the door can check in to", async () => {
    const api = requester(ok({ sessions: [row] }));
    expect(await fetchDoorSessions(api, ID)).toMatchObject({
      kind: "sessions",
      sessions: [{ id: ID, walkIns: true }],
    });
    expect(api.request).toHaveBeenCalledWith({
      method: "GET",
      path: `/v1/operator/events/${ID}/sessions`,
    });
  });

  it("gives the server's reason when this operator has no door", async () => {
    for (const code of ["feature_off", "ability_off", "outside_station"]) {
      const answer = await fetchDoorSessions(requester(error(code)), ID);
      expect(answer).toEqual({ kind: "refused", code, message: null });
    }
  });

  it("tells a removed operator from a sign-out and a bad connection", async () => {
    expect((await fetchDoorSessions(requester(error("not_operator")), ID)).kind).toBe("removed");
    expect((await fetchDoorSessions(requester({ kind: "signed_out" }), ID)).kind).toBe(
      "signed_out",
    );
    expect((await fetchDoorSessions(requester({ kind: "network" }), ID)).kind).toBe("network");
    expect((await fetchDoorSessions(requester(error("internal", 500)), ID)).kind).toBe("network");
    expect((await fetchDoorSessions(requester(ok({ sessions: [{ id: 3 }] })), ID)).kind).toBe(
      "network",
    );
  });
});

describe("checkInPlayer", () => {
  it("sends the scanned code and returns the colour", async () => {
    const api = requester(ok({ result: "checked_in", walkIn: false, player }));
    const answer = await checkInPlayer(api, ID, "code-1");
    expect(answer).toEqual({
      kind: "result",
      result: {
        color: "green",
        message: "door.checkedIn",
        player: SARA,
        points: 0,
      },
    });
    expect(api.request).toHaveBeenCalledWith({
      method: "POST",
      path: `/v1/operator/sessions/${ID}/check-in`,
      body: { code: "code-1" },
      timeoutMs: SCAN_LIMIT_MS,
    });
  });

  it("leaves operator mode for a removed operator and calls an unreadable answer a network problem", async () => {
    expect((await checkInPlayer(requester(error("not_operator")), ID, "c")).kind).toBe("removed");
    expect((await checkInPlayer(requester(ok({ result: "?" })), ID, "c")).kind).toBe("network");
    expect((await checkInPlayer(requester({ kind: "network" }), ID, "c")).kind).toBe("network");
  });
});
