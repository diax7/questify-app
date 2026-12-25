import { describe, expect, it } from "vitest";
import type { ApiRequest, ApiResult } from "#src/api/client.ts";
import type { AuthedResult } from "#src/api/session.ts";
import { CURRENCY_ART, questArt } from "#src/art/meaning.ts";
import type { MyEvent } from "#src/event/launch.ts";
import {
  codeDoor,
  doorAt,
  inviteDoor,
  rehearsalDoor,
  seenBy,
  viaOf,
  type DoorCard,
} from "#src/join/door.ts";
import type { Consent } from "#src/join/join-api.ts";

const headers = new Headers();
const ok = (body: unknown): ApiResult => ({ kind: "ok", status: 200, body, headers });
const fail = (status: number, code: string): ApiResult => ({
  kind: "error",
  status,
  code,
  message: { ar: "م", en: "M" },
  details: {},
  headers,
});

const CARD = {
  version: "0.4",
  title: { ar: "سيرى", en: "Will see" },
  receives: [{ ar: "الاسم", en: "Name" }],
  nameNotice: null,
};
const RULES = {
  fields: [],
  guestListOnly: true,
  emailDomains: ["nakhla.test"],
  welcomePoints: 20,
};
const EVENT = {
  id: "11111111-1111-4111-8111-111111111111",
  joinCode: "LANTERN",
  name: { ar: "مهرجان", en: "Festival" },
  venue: { ar: null, en: "The palm garden" },
  startsAt: "2030-01-01T13:00:00Z",
  endsAt: "2030-01-03T20:00:00Z",
  timezone: "Asia/Riyadh",
  statusNow: "live",
  access: "public",
  join: RULES,
};
const CONSENT: Consent = {
  cardVersion: "0.4",
  nameNotice: "staff",
  answers: { company: "Nakhla" },
  waitlist: false,
};

/** Both ways to the server, answering the same; `signedIn: false` sends every read on as a guest. */
function server(answer: ApiResult, signedIn = true) {
  const asked: string[] = [];
  const sent: unknown[] = [];
  const note = ({ method, path, body }: Omit<ApiRequest, "accessToken">) => {
    asked.push(`${method} ${path}`);
    if (body !== undefined) sent.push(body);
  };
  const session = {
    request: async (request: Omit<ApiRequest, "accessToken">): Promise<AuthedResult> => {
      if (!signedIn) return { kind: "signed_out" };
      note(request);
      return answer;
    },
  };
  const client = {
    request: async (request: ApiRequest) => {
      note(request);
      return answer;
    },
  };
  return { api: { session, client }, asked, sent };
}

const mine = (fields: Partial<MyEvent>): MyEvent => ({
  id: EVENT.id,
  joinCode: "LANTERN",
  name: EVENT.name,
  statusNow: "live",
  status: "active",
  ...fields,
});

describe("the card behind a join code", () => {
  const door = codeDoor("LANTERN", "qr");

  it("reads for a guest as for a player, with the event's times, place and picture", async () => {
    const branding = { accent: null, banner: "7f2", logo: false };
    const kinds = ["quiz", "from_tomorrow", "scan_qr", "vote", "enter_code"];
    const first = ["quiz", "scan_qr", "vote"].map((kind) => questArt(kind).icon);
    const says = { branding, hasRules: true, quests: { count: 9, points: 1, kinds } };
    const body = { event: { ...EVENT, ...says, currency: { icon: "gem" } } };
    for (const signedIn of [true, false]) {
      const { api, asked } = server(ok({ ...body, card: CARD }), signedIn);
      expect(await door.read(api)).toEqual({
        kind: "card",
        face: {
          id: EVENT.id,
          name: EVENT.name,
          venue: EVENT.venue,
          statusNow: "live",
          times: { starts: EVENT.startsAt, ends: EVENT.endsAt, zone: "Asia/Riyadh" },
          banner: "/v1/public/events/LANTERN/images/banner?size=medium",
          coin: CURRENCY_ART.gem,
        },
        card: CARD,
        rules: RULES,
        asks: false,
        more: { code: "LANTERN", rules: true, quests: first, wins: [] },
      });
      expect(asked).toEqual(["GET /v1/public/events/LANTERN"]);
    }
  });

  it("shows an older server's card without a picture, rules or quests, and says who answers requests", async () => {
    const { api } = server(ok({ event: { ...EVENT, access: "private" }, card: CARD }));
    const answer = await door.read(api);
    expect(answer).toMatchObject({ asks: true, more: { rules: false, quests: null } });
    expect(answer).toMatchObject({ face: { banner: null, coin: CURRENCY_ART.coin } });
  });

  it("carries what can be won there", async () => {
    const name = { ar: "جهاز", en: "A console" };
    const prizes = [{ name, kind: "physical", rankFrom: 1, rankTo: 1 }];
    const { api } = server(ok({ event: { ...EVENT, prizes }, card: CARD }));
    expect(await door.read(api)).toMatchObject({
      more: { wins: [{ name, art: "medal-gold" }] },
    });
  });

  it("offers no list of quests for an event that has none", async () => {
    const { api } = server(
      ok({ event: { ...EVENT, quests: { count: 0, points: 0 } }, card: CARD }),
    );
    expect(await door.read(api)).toMatchObject({ more: { quests: null } });
  });

  it("says why there is no card", async () => {
    expect(await door.read(server(fail(404, "not_found")).api)).toEqual({ kind: "not_found" });
    expect(await door.read(server(fail(429, "too_many_attempts")).api)).toEqual({
      kind: "throttled",
      seconds: 60,
    });
    expect(await door.read(server({ kind: "network" }).api)).toEqual({ kind: "network" });
  });

  it("joins with the code, the way the person came and what they agreed to", async () => {
    const { api, asked, sent } = server(ok({ eventId: EVENT.id, status: "active", welcome: 20 }));
    expect(await door.join(api.session, CONSENT)).toMatchObject({ kind: "joined", welcome: 20 });
    await door.join(api.session, {
      ...CONSENT,
      nameNotice: undefined,
      answers: {},
      waitlist: true,
    });
    expect(asked).toEqual(["POST /v1/join", "POST /v1/join"]);
    expect(sent).toEqual([
      {
        joinCode: "LANTERN",
        via: "qr",
        cardVersion: "0.4",
        nameNotice: "staff",
        answers: { company: "Nakhla" },
      },
      { joinCode: "LANTERN", via: "qr", cardVersion: "0.4", waitlist: true },
    ]);
  });
});

describe("an invitation", () => {
  const { joinCode: _code, ...invited } = EVENT;
  const door = inviteDoor(EVENT.id);

  it("is the card without the locks an invited player passes, and without waiting", async () => {
    const event = { ...invited, access: "private" };
    const { api, asked } = server(ok({ invitations: [{ event, card: CARD }] }));
    expect(await door.read(api)).toMatchObject({
      kind: "card",
      asks: false,
      more: null,
      rules: { guestListOnly: false, emailDomains: [], welcomePoints: 20 },
      face: { banner: null },
    });
    expect(asked).toEqual(["GET /v1/me/invitations"]);
  });

  it("is gone when it is not listed any more, and needs a player", async () => {
    expect(await door.read(server(ok({ invitations: [] })).api)).toEqual({ kind: "gone" });
    expect(await door.read(server(ok({}), false).api)).toEqual({ kind: "signed_out" });
    expect(await door.read(server(fail(500, "internal")).api)).toEqual({ kind: "network" });
  });

  it("joins by the event, without a code", async () => {
    const { api, sent } = server(ok({ eventId: EVENT.id, status: "active" }));
    await door.join(api.session, { ...CONSENT, answers: {} });
    expect(sent).toEqual([
      { eventId: EVENT.id, via: "invite", cardVersion: "0.4", nameNotice: "staff" },
    ]);
  });
});

describe("a rehearsal", () => {
  const door = rehearsalDoor("ABCD-2345");
  const event = { id: EVENT.id, name: EVENT.name, venue: EVENT.venue, statusNow: "scheduled" };

  it("is the card without times, and joins as an account that is in at once", async () => {
    const { api } = server(ok({ event, card: CARD }));
    expect(await door.read(api)).toMatchObject({ kind: "card", face: { times: null }, more: null });
    const { api: joins, asked, sent } = server(ok({ eventId: EVENT.id, alreadyMember: true }));
    expect(await door.join(joins.session, CONSENT)).toEqual({
      kind: "joined",
      eventId: EVENT.id,
      status: "active",
      alreadyMember: true,
      welcome: 0,
      waitlisted: false,
    });
    expect(asked).toEqual(["POST /v1/rehearsals/join"]);
    expect(sent).toEqual([{ code: "ABCD-2345", cardVersion: "0.4" }]);
  });

  it("needs a player, and passes on what the server says", async () => {
    expect(await door.read(server(ok({}), false).api)).toEqual({ kind: "signed_out" });
    expect(await door.read(server(fail(404, "rehearsal_closed")).api)).toEqual({
      kind: "not_found",
    });
    const refused = server(fail(409, "rehearsal_full"));
    expect(await door.join(refused.api.session, CONSENT)).toMatchObject({ code: "rehearsal_full" });
  });
});

describe("the address of a card", () => {
  it("opens a rehearsal for a code with a dash and an event for any other", () => {
    expect(doorAt("lantern", "qr")).toMatchObject({
      kind: "code",
      place: "code:LANTERN",
      back: { code: "LANTERN", via: "qr" },
    });
    expect(doorAt("abcd-2345", undefined)).toMatchObject({
      kind: "rehearsal",
      place: "rehearsal:ABCD-2345",
      back: { code: "ABCD-2345" },
    });
  });

  it("takes only the ways it knows", () => {
    for (const via of ["code", "qr", "link", "public_list"]) expect(viaOf(via)).toBe(via);
    for (const other of [undefined, "", "invite", "QR", ["qr"], 1])
      expect(viaOf(other)).toBe("code");
  });
});

describe("what the player's own events say about a card (PG-16)", () => {
  const door = codeDoor("LANTERN", "link");
  const card = { kind: "card", face: { id: EVENT.id } } as DoorCard;

  it("knows who is in, who waits, who is in line and who was declined", () => {
    const standing = (fields: Partial<MyEvent>) => seenBy([mine(fields)], door, card).standing;
    expect(standing({})).toBe("member");
    expect(standing({ status: "pending" })).toBe("waiting");
    expect(standing({ status: "pending", waitlisted: true })).toBe("queued");
    expect(standing({ status: "declined" })).toBe("declined");
    expect(standing({ id: "other" })).toBe("guest");
    expect(seenBy([], door, card)).toEqual({ answer: card, standing: "guest" });
  });

  it("opens an invitation this player has taken, instead of calling it closed", () => {
    const invite = inviteDoor(EVENT.id);
    const own = mine({ startsAt: EVENT.startsAt, endsAt: EVENT.endsAt, timezone: "Asia/Riyadh" });
    const seen = seenBy([own], invite, { kind: "gone" });
    expect(seen.standing).toBe("member");
    expect(seen.answer).toMatchObject({
      kind: "card",
      card: null,
      face: { id: EVENT.id, times: { zone: "Asia/Riyadh" } },
    });
    expect(seenBy([mine({ startsAt: null })], invite, { kind: "gone" }).answer).toMatchObject({
      face: { times: null },
    });
    expect(seenBy([mine({ id: "other" })], invite, { kind: "gone" })).toEqual({
      answer: { kind: "gone" },
      standing: "guest",
    });
  });

  it("changes nothing about a code nobody has or a lost connection", () => {
    const answers = [
      { kind: "not_found" },
      { kind: "throttled", seconds: 30 },
      { kind: "network" },
      { kind: "signed_out" },
    ] as const;
    for (const answer of answers)
      expect(seenBy([mine({})], door, answer)).toEqual({ answer, standing: "guest" });
  });
});
