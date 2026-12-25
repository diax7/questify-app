import { describe, expect, it } from "vitest";
import type { Api } from "#src/api/ask-public.ts";
import type { ApiRequest, ApiResult } from "#src/api/client.ts";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { routeForIncoming } from "#src/join/deep-link.ts";
import {
  askCard,
  fetchInvitations,
  joinByCode,
  joinInvited,
  noCard,
  readCard,
  readJoinCard,
  readRules,
  type Consent,
} from "#src/join/join-api.ts";

const headers = new Headers();
const CARD = {
  version: "0.1",
  title: { ar: "سيرى", en: "Will see" },
  receives: [{ ar: "الاسم", en: "Name" }],
  nameNotice: null,
};
const EVENT = {
  id: "e1",
  joinCode: "ABC234",
  name: { ar: null, en: "Fest" },
  venue: { ar: null, en: null },
  startsAt: "2030-01-01T00:00:00Z",
  endsAt: "2030-01-02T00:00:00Z",
  timezone: "Asia/Riyadh",
  statusNow: "live",
  access: "public",
};
const NO_RULES = { fields: [], guestListOnly: false, emailDomains: [], welcomePoints: null };
const RULES = {
  fields: [
    { id: "f1", kind: "company", label: { ar: null, en: null }, required: true, options: null },
    {
      id: "f2",
      kind: "custom",
      label: { ar: "اللون", en: null },
      required: false,
      options: [
        { id: "red", ar: "أحمر", en: "Red" },
        { id: "blue", ar: null, en: "Blue" },
      ],
    },
  ],
  guestListOnly: true,
  emailDomains: ["acme.sa"],
  welcomePoints: 50,
};
const cardBody = (event: unknown) => ({ event, card: CARD });
const MESSAGE = { ar: "م", en: "M" };
const fail = (status: number, code: string, details: Record<string, unknown> = {}): ApiResult => ({
  kind: "error",
  status,
  code,
  message: MESSAGE,
  details,
  headers,
});

/** The API as a person meets it who is not signed in. */
const guestAnswering = (answer: ApiResult) => {
  const calls: ApiRequest[] = [];
  const api: Api = {
    session: { request: async () => ({ kind: "signed_out" }) },
    client: {
      request: async (request) => {
        calls.push(request);
        return answer;
      },
    },
  };
  return { api, calls };
};

const sessionAnswering = (answer: AuthedResult) => {
  const calls: Array<Omit<ApiRequest, "accessToken">> = [];
  return {
    calls,
    session: {
      request: async (request: Omit<ApiRequest, "accessToken">) => {
        calls.push(request);
        return answer;
      },
    },
  };
};

describe("the join card", () => {
  it("reads a card, and refuses one of the wrong shape", async () => {
    const { api, calls } = guestAnswering({
      kind: "ok",
      status: 200,
      body: { event: EVENT, card: CARD },
      headers,
    });
    // An API from before T-212 sends no join rules: the card asks nothing and locks nothing.
    expect(await askCard(api, "abc 234")).toEqual({
      kind: "card",
      event: { ...EVENT, join: NO_RULES },
      card: CARD,
    });
    expect(calls[0]?.path).toBe("/v1/public/events/abc%20234");
    for (const body of [
      { event: EVENT },
      { event: { ...EVENT, statusNow: "draft" }, card: CARD },
      { event: { ...EVENT, access: "secret" }, card: CARD },
      { event: { ...EVENT, id: 1 }, card: CARD },
      { event: { ...EVENT, name: "Fest" }, card: CARD },
      { event: EVENT, card: { ...CARD, version: 1 } },
      { event: EVENT, card: { ...CARD, receives: [{ en: "x" }] } },
      {
        event: { ...EVENT, join: { ...RULES, fields: [{ id: "f", kind: "company" }] } },
        card: CARD,
      },
      {
        event: {
          ...EVENT,
          join: { ...RULES, fields: [{ ...RULES.fields[0], options: [{ ar: "x" }] }] },
        },
        card: CARD,
      },
      {
        event: { ...EVENT, join: { ...RULES, fields: [{ ...RULES.fields[0], options: "red" }] } },
        card: CARD,
      },
      { event: { ...EVENT, join: { ...RULES, guestListOnly: "yes" } }, card: CARD },
      { event: { ...EVENT, join: { ...RULES, emailDomains: [1] } }, card: CARD },
      { event: { ...EVENT, join: { ...RULES, welcomePoints: "5" } }, card: CARD },
      { event: { ...EVENT, join: null }, card: CARD },
      null,
    ]) {
      expect(readCard(body), JSON.stringify(body)).toBeUndefined();
    }
    expect(
      await askCard(guestAnswering({ kind: "ok", status: 200, body: {}, headers }).api, "X"),
    ).toEqual({
      kind: "network",
    });
  });

  it("reads the event's join rules, keeping a field of a kind this build does not know", () => {
    expect(readCard({ event: { ...EVENT, join: RULES }, card: CARD })?.event.join).toEqual(RULES);
    // An API from before T-220 sends no options, and an option may leave a language out: both read as null.
    const older = {
      ...RULES,
      fields: [
        { id: "f1", kind: "badge_color", label: { ar: null, en: null }, required: true },
        {
          ...RULES.fields[1],
          options: [
            { id: "red", en: "Red" },
            { id: "blue", ar: "أزرق" },
          ],
        },
      ],
    };
    expect(readCard({ event: { ...EVENT, join: older }, card: CARD })?.event.join.fields).toEqual([
      {
        id: "f1",
        kind: "badge_color",
        label: { ar: null, en: null },
        required: true,
        options: null,
      },
      {
        ...RULES.fields[1],
        options: [
          { id: "red", ar: null, en: "Red" },
          { id: "blue", ar: "أزرق", en: null },
        ],
      },
    ]);
  });

  it("reads the rules alone: none when absent, null welcome points, and nothing malformed", () => {
    expect(readRules(undefined)).toEqual(NO_RULES);
    expect(readRules(RULES)).toEqual(RULES);
    expect(readRules({ ...RULES, welcomePoints: null })?.welcomePoints).toBeNull();
    expect(readRules({ ...RULES, fields: [] })?.fields).toEqual([]);
    for (const bad of [
      null,
      "rules",
      [],
      { ...RULES, fields: undefined },
      { ...RULES, fields: "none" },
      { ...RULES, fields: [null] },
      { ...RULES, guestListOnly: undefined },
      { ...RULES, emailDomains: "acme.sa" },
      { ...RULES, emailDomains: undefined },
      { ...RULES, emailDomains: ["a", 2] },
      { ...RULES, welcomePoints: undefined },
      { ...RULES, welcomePoints: "50" },
    ]) {
      expect(readRules(bad), JSON.stringify(bad)).toBeUndefined();
    }
  });

  it("checks each of the event's own strings and shapes, and the code only on a card", () => {
    const { joinCode: _code, ...noCode } = EVENT;
    expect(readCard(cardBody({ ...noCode, join: RULES }))).toBeUndefined();
    for (const key of ["id", "startsAt", "endsAt", "timezone", "joinCode"]) {
      expect(readCard(cardBody({ ...EVENT, [key]: 5 })), key).toBeUndefined();
    }
    expect(readCard(cardBody({ ...EVENT, venue: null }))).toBeUndefined();
    expect(readCard(cardBody({ ...EVENT, name: null }))).toBeUndefined();
    for (const statusNow of ["scheduled", "live", "ended"]) {
      expect(readCard(cardBody({ ...EVENT, statusNow })), statusNow).toBeDefined();
    }
    for (const access of ["public", "unlisted", "private"]) {
      expect(readCard(cardBody({ ...EVENT, access })), access).toBeDefined();
    }
    expect(readCard(cardBody({ ...EVENT, join: undefined }))?.event.join).toEqual(NO_RULES);
    expect(readCard(cardBody({ ...EVENT, join: { ...RULES, fields: "x" } }))).toBeUndefined();
  });

  it("maps a missing code, a busy network and an outage", async () => {
    expect(await askCard(guestAnswering(fail(404, "not_found")).api, "X")).toEqual({
      kind: "not_found",
    });
    expect(await askCard(guestAnswering(fail(429, "too_many_attempts")).api, "X")).toEqual({
      kind: "throttled",
      seconds: 60,
    });
    expect(await askCard(guestAnswering(fail(500, "internal_error")).api, "X")).toEqual({
      kind: "network",
    });
    expect(await askCard(guestAnswering({ kind: "network" }).api, "X")).toEqual({
      kind: "network",
    });
  });
});

const busy = (details: Record<string, unknown>) => noCard({ status: 429, details });

describe("a card that could not be read", () => {
  it("is held back for as long as the server asks, and for a minute when it does not say", () => {
    expect(busy({ retryAfterSeconds: 25 })).toEqual({ kind: "throttled", seconds: 25 });
    for (const details of [{}, { retryAfterSeconds: "25" }, { retryAfterSeconds: 0 }])
      expect(busy(details)).toEqual({ kind: "throttled", seconds: 60 });
  });

  it("tells a code nobody has from a call that did not work", () => {
    expect(noCard({ status: 404, details: {} })).toEqual({ kind: "not_found" });
    for (const status of [400, 500, 503])
      expect(noCard({ status, details: {} })).toEqual({ kind: "network" });
  });
});

const CONSENT: Consent = {
  cardVersion: "0.1",
  nameNotice: undefined,
  answers: {},
  waitlist: false,
};
const join = (session: Pick<Session, "request">, over: Partial<Consent> = {}) =>
  joinByCode(session, { code: "ABC234", via: "public_list" }, { ...CONSENT, ...over });
/** The answer to a join whose card is not the one in force. */
const onOldCard = (card: unknown) =>
  join(sessionAnswering(fail(422, "card_version_stale", { card })).session);

describe("joining", () => {
  const JOIN_BODY = { joinCode: "ABC234", via: "public_list", cardVersion: "0.1" };

  it("joins with the card the person saw, and reads a pending or repeated join", async () => {
    const { session, calls } = sessionAnswering({
      kind: "ok",
      status: 200,
      body: { enrollmentId: "n", eventId: "e1", status: "pending", alreadyMember: true },
      headers,
    });
    expect(await join(session)).toEqual({
      kind: "joined",
      eventId: "e1",
      status: "pending",
      alreadyMember: true,
      welcome: 0,
      waitlisted: false,
    });
    expect(calls[0]).toEqual({
      method: "POST",
      path: "/v1/join",
      body: { joinCode: "ABC234", via: "public_list", cardVersion: "0.1" },
    });
    expect(
      await join(
        sessionAnswering({
          kind: "ok",
          status: 200,
          body: { eventId: "e1", status: "active", welcome: 40 },
          headers,
        }).session,
      ),
    ).toEqual({
      kind: "joined",
      eventId: "e1",
      status: "active",
      alreadyMember: false,
      welcome: 40,
      waitlisted: false,
    });
    for (const welcome of [-5, 0, "40", null]) {
      const read = await join(
        sessionAnswering({ kind: "ok", status: 200, body: { eventId: "e1", welcome }, headers })
          .session,
      );
      expect(read, String(welcome)).toMatchObject({ kind: "joined", welcome: 0 });
    }
    expect(
      await join(sessionAnswering({ kind: "ok", status: 200, body: {}, headers }).session),
    ).toEqual({
      kind: "network",
    });
  });

  it("joins the waiting list when asked, and reads the flag only on a pending join", async () => {
    const { session, calls } = sessionAnswering({
      kind: "ok",
      status: 200,
      body: { eventId: "e1", status: "pending", waitlisted: true },
      headers,
    });
    expect(await join(session, { waitlist: true })).toMatchObject({
      kind: "joined",
      status: "pending",
      waitlisted: true,
    });
    expect(calls[0]?.body).toEqual({ ...JOIN_BODY, waitlist: true });
    expect(
      await join(
        sessionAnswering({
          kind: "ok",
          status: 200,
          body: { eventId: "e1", status: "active", waitlisted: true },
          headers,
        }).session,
      ),
    ).toMatchObject({ status: "active", waitlisted: false });
    const invited = sessionAnswering(fail(409, "event_full", { waitlist: true }));
    expect(await joinInvited(invited.session, "e9", { ...CONSENT, waitlist: true })).toEqual({
      kind: "refused",
      code: "event_full",
      problem: MESSAGE,
    });
    expect(invited.calls[0]?.body).toEqual({
      eventId: "e9",
      via: "invite",
      cardVersion: "0.1",
      waitlist: true,
    });
  });

  it("sends the answers only when there are some, and points at the field the API names", async () => {
    const { session, calls } = sessionAnswering(fail(422, "invalid_join_answers", { field: "f1" }));
    expect(await join(session, { answers: { f1: "Acme" } })).toEqual({
      kind: "invalid_answers",
      field: "f1",
      problem: MESSAGE,
    });
    expect(calls[0]?.body).toEqual({ ...JOIN_BODY, answers: { f1: "Acme" } });
    await join(session);
    expect(calls[1]?.body).toEqual(JOIN_BODY);
    expect(await join(sessionAnswering(fail(422, "invalid_join_answers")).session)).toEqual({
      kind: "invalid_answers",
      field: null,
      problem: MESSAGE,
    });
  });

  it("joins an invitation by its event, without a code", async () => {
    const { session, calls } = sessionAnswering({
      kind: "ok",
      status: 200,
      body: { eventId: "e9", status: "active", welcome: 10 },
      headers,
    });
    expect(
      await joinInvited(session, "e9", { ...CONSENT, cardVersion: "0.2", answers: { f1: "A" } }),
    ).toMatchObject({ kind: "joined", eventId: "e9", welcome: 10 });
    expect(calls[0]).toEqual({
      method: "POST",
      path: "/v1/join",
      body: { eventId: "e9", via: "invite", cardVersion: "0.2", answers: { f1: "A" } },
    });
  });

  it("reads the invitations, and fails the list on one of another shape", async () => {
    const { joinCode: _code, ...invited } = EVENT;
    const ok = (body: unknown) => sessionAnswering({ kind: "ok", status: 200, body, headers });
    expect(
      await fetchInvitations(
        ok({ invitations: [{ event: { ...invited, join: RULES }, card: CARD }] }).session,
      ),
    ).toEqual({
      kind: "list",
      invitations: [{ event: { ...invited, join: RULES }, card: CARD }],
    });
    for (const body of [
      { invitations: [{ event: invited }] },
      { invitations: [{ event: { ...invited, id: 3 }, card: CARD }] },
      { invitations: ["x"] },
      { invitations: "none" },
      null,
    ]) {
      expect(await fetchInvitations(ok(body).session), JSON.stringify(body)).toEqual({
        kind: "network",
      });
    }
    expect(await fetchInvitations(sessionAnswering({ kind: "signed_out" }).session)).toEqual({
      kind: "signed_out",
    });
    expect(await fetchInvitations(sessionAnswering(fail(500, "internal_error")).session)).toEqual({
      kind: "network",
    });
  });

  it("shows a changed card instead of joining on it", async () => {
    const NEW = { ...CARD, version: "0.2" };
    expect(await onOldCard(NEW)).toEqual({ kind: "stale", card: NEW });
    expect(await onOldCard({ version: "0.2" })).toEqual({
      kind: "refused",
      code: "card_version_stale",
      problem: MESSAGE,
    });
  });

  it("reads who the card says will see the full name, and nothing from an older API (T-615)", () => {
    const text = { ar: "يرى الجميع اسمك", en: "Everyone sees your name" };
    expect(readJoinCard({ ...CARD, nameNotice: { audience: "everyone", text } })).toEqual({
      ...CARD,
      nameNotice: { audience: "everyone", text },
    });
    const { nameNotice: _none, ...older } = CARD;
    expect(readJoinCard(older)).toEqual({ ...CARD, nameNotice: null });
    for (const broken of [
      { audience: "public", text },
      { audience: "staff", text: { en: "only" } },
      "everyone",
    ]) {
      expect(readJoinCard({ ...CARD, nameNotice: broken }), JSON.stringify(broken)).toBeUndefined();
    }
  });

  it("sends back the audience the card showed, and nothing when it showed none (T-615)", async () => {
    const answer = { kind: "ok", status: 200, body: { eventId: "e1", status: "active" }, headers };
    const first = sessionAnswering(answer as never);
    await join(first.session, { nameNotice: "everyone" });
    expect(first.calls[0]).toMatchObject({ body: { cardVersion: "0.1", nameNotice: "everyone" } });
    const none = sessionAnswering(answer as never);
    await join(none.session);
    expect(Object.keys((none.calls[0] as { body: object }).body)).not.toContain("nameNotice");
    const invited = sessionAnswering(answer as never);
    await joinInvited(invited.session, "e9", { ...CONSENT, nameNotice: "staff" });
    expect(invited.calls[0]).toMatchObject({ body: { via: "invite", nameNotice: "staff" } });
  });

  it("shows the card with the notice a join was refused on", async () => {
    const text = { ar: "يرى الفريق اسمك", en: "Staff see your name" };
    const NEW = { ...CARD, nameNotice: { audience: "staff", text } };
    expect(await onOldCard(NEW)).toEqual({ kind: "stale", card: NEW });
  });

  it("passes refusals, a lost session and the network on", async () => {
    for (const code of [
      "event_ended",
      "event_full",
      "join_method_off",
      "join_not_allowed",
      "not_found",
      "too_many_attempts",
    ]) {
      expect(await join(sessionAnswering(fail(403, code)).session)).toEqual({
        kind: "refused",
        code,
        problem: MESSAGE,
      });
    }
    expect(await join(sessionAnswering({ kind: "signed_out" }).session)).toEqual({
      kind: "signed_out",
    });
    expect(await join(sessionAnswering({ kind: "network" }).session)).toEqual({
      kind: "network",
    });
  });
});

describe("routeForIncoming", () => {
  it("opens the join card for the join link, as a full URL or a path", () => {
    for (const incoming of [
      "https://questify.nafes.com/ar/e/abc234",
      "https://questify.sa/ar/e/abc234",
      "https://questify.nafes.com/en/e/ABC234/",
      "https://questify.sa/en/e/ABC234?utm_source=poster",
      "/ar/e/abc234",
      "/en/e/ABC234/",
      "/en/e/ABC234?utm=1",
    ]) {
      expect(routeForIncoming(incoming), incoming).toBe("/join/ABC234?via=link");
    }
  });

  it("opens an operator invite's confirm screen from the app link or the invite address", () => {
    const token = "A".repeat(49) + "Q";
    for (const incoming of [
      `questify://operator-invite/${token}`,
      `/operator-invite/${token}`,
      `operator-invite/${token}`,
      `https://questify.nafes.com/ar/op#${token}`,
    ]) {
      expect(routeForIncoming(incoming), incoming).toBe(`/operator-invite/${token}`);
    }
    expect(routeForIncoming("/operator-invite/short")).toBe("/");
  });

  it("opens Home for anything else, never reading a bare segment as a code", () => {
    for (const incoming of [
      "/ABC234",
      "ABC234",
      "/settings",
      "/fr/e/ABC234",
      "/ar/q/ABC234",
      "https://evil.test/ar/e/ABC234",
      "questify://e/ABC234",
      "",
    ]) {
      expect(routeForIncoming(incoming), incoming).toBe("/");
    }
  });
});
