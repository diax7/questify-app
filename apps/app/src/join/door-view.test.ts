import { MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import type { MyEvent } from "#src/event/launch.ts";
import {
  AT_THE_DOOR,
  doorStep,
  tapOf,
  viewOf,
  waits,
  type DoorEvent,
  type DoorState,
} from "#src/join/door-view.ts";
import { codeDoor, inviteDoor, type DoorAnswer, type DoorCard } from "#src/join/door.ts";
import type { JoinCard, JoinField, JoinOutcome } from "#src/join/join-api.ts";

const door = codeDoor("LANTERN", "qr");
const WORDS = { ar: "م", en: "M" };
const field = (id: string, required = true): JoinField => ({
  id,
  kind: "custom",
  label: { ar: null, en: id },
  required,
  options: null,
});
const JOIN_CARD: JoinCard = {
  version: "0.4",
  title: WORDS,
  receives: [WORDS],
  nameNotice: { audience: "staff", text: WORDS },
};
const CARD: DoorCard = {
  kind: "card",
  face: {
    id: "e1",
    name: WORDS,
    venue: null,
    statusNow: "live",
    times: null,
    banner: null,
    coin: CURRENCY_ART.coin,
  },
  card: JOIN_CARD,
  rules: {
    fields: [field("company"), field("size", false)],
    guestListOnly: false,
    emailDomains: [],
    welcomePoints: null,
  },
  asks: false,
  more: null,
};
const NOW = Date.parse("2026-12-24T18:00:00Z");
const after = (...events: readonly DoorEvent[]): DoorState => events.reduce(doorStep, AT_THE_DOOR);
const got = (answer: DoorAnswer): DoorEvent => ({ type: "read", answer, now: NOW });
const read = got(CARD);
const typed: DoorEvent = { type: "typed", field: "company", value: " Nakhla " };
const sent: DoorEvent = { type: "sent" };
const answer = (outcome: JoinOutcome): DoorEvent => ({ type: "answered", outcome, now: NOW });
const refuse = (code: string): DoorEvent => answer({ kind: "refused", code, problem: WORDS });
const joined = (over: Partial<Extract<JoinOutcome, { kind: "joined" }>> = {}): DoorEvent =>
  answer({
    kind: "joined",
    eventId: "e1",
    status: "active",
    alreadyMember: false,
    welcome: 20,
    waitlisted: false,
    ...over,
  });
const mine = (over: Partial<MyEvent> = {}): MyEvent => ({
  id: "e1",
  joinCode: "LANTERN",
  name: WORDS,
  statusNow: "live",
  status: "active",
  ...over,
});
const ended = (statusNow: string) => after(got({ ...CARD, face: { ...CARD.face, statusNow } }));
const stageOf = (state: DoorState, own: readonly MyEvent[] | null = null) => {
  const view = viewOf(door, state, own);
  return view.kind === "card" ? view.stage : view.kind === "stop" ? view.stop : view.kind;
};

const without = (kind: "not_found" | "gone" | "network") => stageOf(after(got({ kind })));
const busy = got({ kind: "throttled", seconds: 45 });
/** Until when a stop says there is no use in trying again. */
const heldBy = (state: DoorState) => {
  const view = viewOf(door, state, null);
  return view.kind === "stop" ? view.held : undefined;
};

describe("the tap on Join", () => {
  it("points at the first empty field that is needed, and sends nothing", () => {
    expect(tapOf(after(read))).toEqual({ missing: "company" });
    const state = after(read, { type: "missing", field: "company" });
    expect(state.pointed).toEqual({ field: "company", problem: null });
    expect(state.busy).toBe(false);
    expect(doorStep(state, { type: "typed", field: "size", value: "4" }).pointed).toBeDefined();
    expect(doorStep(state, typed).pointed).toBeUndefined();
  });

  it("says yes to the card that stood there, with the answers that were typed", () => {
    expect(tapOf(after(read, typed))).toEqual({
      consent: {
        cardVersion: "0.4",
        nameNotice: "staff",
        answers: { company: "Nakhla" },
        waitlist: false,
      },
    });
  });

  it("does nothing without a card, or for somebody who is in already", () => {
    expect(tapOf(AT_THE_DOOR)).toBeUndefined();
    expect(tapOf(after(got({ ...CARD, card: null })))).toBeUndefined();
  });
});

describe("the answer to a join", () => {
  it("opens the gate only once the server has said so", () => {
    expect(stageOf(after(read, typed, sent))).toBe("outside");
    expect(after(read, typed, sent).busy).toBe(true);
    expect(stageOf(after(read, typed, sent, joined()))).toBe("inside");
    expect(stageOf(after(read, sent, joined({ status: "pending" })))).toBe("waiting");
    expect(stageOf(after(read, sent, joined({ status: "pending", waitlisted: true })))).toBe(
      "queued",
    );
  });

  it("keeps the button after a lost connection, with everything that was typed", () => {
    const state = after(read, typed, sent, answer({ kind: "network" }));
    expect(state).toMatchObject({ busy: false, problem: MESSAGES["join.network"] });
    expect(state.typed).toEqual({ company: " Nakhla " });
    expect(stageOf(state)).toBe("outside");
    expect(doorStep(state, sent).problem).toBeNull();
  });

  it("offers the waiting list of a full event, and keeps offering it", () => {
    const state = after(read, typed, sent, refuse("event_full"));
    expect(state).toMatchObject({ full: true, problem: WORDS });
    expect(tapOf(state)).toMatchObject({ consent: { waitlist: true } });
    expect(after(read, typed, sent, refuse("event_full"), sent, refuse("other")).full).toBe(true);
  });

  it("says that the card has changed, and the next tap says yes to the one that was read since, whole", () => {
    const next: JoinCard = { ...JOIN_CARD, version: "0.5" };
    // The refusal's own card says nothing about who will see the full name.
    const short = { ...next, nameNotice: null };
    const refusal = answer({ kind: "stale", card: short });
    const state = after(read, typed, sent, got({ ...CARD, card: next }), refusal);
    expect(state).toMatchObject({ busy: false, problem: MESSAGES["join.stale"] });
    expect(tapOf(state)).toMatchObject({
      consent: { cardVersion: "0.5", nameNotice: "staff", answers: { company: "Nakhla" } },
    });
  });

  it("puts a refused answer at its field, and at the button when the card has no such field", () => {
    const refusal = (name: string | null) =>
      after(read, typed, sent, answer({ kind: "invalid_answers", field: name, problem: WORDS }));
    expect(refusal("company")).toMatchObject({
      pointed: { field: "company", problem: WORDS },
      problem: null,
    });
    for (const name of ["gone", null])
      expect(refusal(name)).toMatchObject({ pointed: undefined, problem: WORDS });
  });

  it("ends where another try would change nothing, with the server's words", () => {
    for (const [code, stop] of [
      ["join_method_off", "closed"],
      ["join_not_allowed", "closed"],
      ["join_invite_only", "invited"],
      ["join_declined", "closed"],
      ["rehearsal_full", "closed"],
      ["rehearsal_over", "closed"],
      ["join_domain_required", "email"],
      ["rehearsing", "inside"],
      ["already_player", "inside"],
      ["maintenance", "paused"],
      ["not_found", "not_found"],
      ["rehearsal_closed", "not_found"],
    ] as const)
      expect(viewOf(door, after(read, sent, refuse(code)), null)).toEqual({
        kind: "stop",
        stop,
        words: WORDS,
        eventId: "e1",
        held: stop === "paused" ? NOW + 60_000 : null,
      });
    expect(stageOf(after(read, sent, refuse("event_ended")))).toBe("over");
    expect(stageOf(after(read, sent, refuse("too_many_attempts")))).toBe("outside");
    expect(stageOf(after(read, sent, refuse("toString")))).toBe("outside");
  });

  it("stays on a pause while it tries again, and leaves it with the answer", () => {
    const again = after(read, sent, refuse("maintenance"), sent);
    expect(again.busy).toBe(true);
    expect(stageOf(again)).toBe("paused");
    expect(stageOf(doorStep(again, joined()))).toBe("inside");
    expect(stageOf(doorStep(again, answer({ kind: "network" })))).toBe("outside");
  });
});

describe("the way on from a refusal", () => {
  it("puts it away for a person who does something about it, and the card has its button again", () => {
    const refused = after(read, typed, sent, refuse("join_domain_required"));
    expect(stageOf(refused)).toBe("email");
    const back = doorStep(refused, { type: "again" });
    expect(stageOf(back)).toBe("outside");
    expect(back.typed).toEqual({ company: " Nakhla " });
    expect(tapOf(back)).toMatchObject({ consent: { cardVersion: "0.4" } });
    const problem = after(read, typed, sent, refuse("event_full"), { type: "again" });
    expect(problem.problem).toBeNull();
  });

  it("keeps the card when reading it once more does not get through", () => {
    const lost: DoorEvent = got({ kind: "network" });
    expect(stageOf(after(read, lost))).toBe("outside");
    expect(stageOf(after(lost))).toBe("failed");
    expect(stageOf(after(lost, read))).toBe("outside");
    // The server's own word about the card counts at once.
    expect(stageOf(after(read, got({ kind: "not_found" })))).toBe("not_found");
  });
});

describe("what the screen shows", () => {
  it("waits for the card, and for the player's own events", () => {
    expect(viewOf(door, AT_THE_DOOR, null)).toEqual({ kind: "loading" });
    expect(viewOf(door, after(read), undefined)).toEqual({ kind: "loading" });
    expect(stageOf(after(got({ kind: "signed_out" })))).toBe("loading");
  });

  it("knows a member, a request, a place in line and a refusal from before", () => {
    const state = after(read);
    expect(stageOf(state, [mine()])).toBe("inside");
    expect(stageOf(state, [mine({ status: "pending" })])).toBe("waiting");
    expect(stageOf(state, [mine({ status: "pending", waitlisted: true })])).toBe("queued");
    expect(viewOf(door, state, [mine({ status: "declined" })])).toEqual({
      kind: "stop",
      stop: "closed",
      words: MESSAGES["eventHome.declined"],
      eventId: "e1",
      held: null,
    });
  });

  it("hears of the organizer's answer to a request that was made here", () => {
    const asked = after(read, sent, joined({ status: "pending" }));
    const queued = after(read, sent, joined({ status: "pending", waitlisted: true }));
    const seen = (state: DoorState, own: readonly MyEvent[] | null) =>
      waits(viewOf(door, state, own)) ? "waits" : stageOf(state, own);
    expect([seen(asked, []), seen(asked, null), seen(queued, [])]).toEqual(Array(3).fill("waits"));
    expect(seen(asked, [mine({ status: "pending" })])).toBe("waits");
    expect(seen(asked, [mine()])).toBe("inside");
    expect(seen(queued, [mine()])).toBe("inside");
    expect(seen(asked, [mine({ status: "declined" })])).toBe("closed");
    expect(waits(viewOf(door, after(read), null))).toBe(false);
  });
  it("is over for a guest once the event has ended; who was in still goes in", () => {
    expect(stageOf(ended("ended"))).toBe("over");
    expect(stageOf(ended("archived"))).toBe("over");
    expect(stageOf(ended("scheduled"))).toBe("outside");
    expect(stageOf(ended("ended"), [mine()])).toBe("inside");
  });

  it("says why there is no card", () => {
    expect(without("network")).toBe("failed");
    expect(without("not_found")).toBe("not_found");
    expect(stageOf(after(busy))).toBe("throttled");
    expect(without("gone")).toBe("gone");
  });

  it("asks nobody to try again before that can help", () => {
    expect(heldBy(after(busy))).toBe(NOW + 45_000);
    expect(heldBy(after(read, typed, sent, refuse("maintenance")))).toBe(NOW + 60_000);
    // Any other refusal, and a card that could be read after all, hold nobody back.
    expect(heldBy(after(read, typed, sent, refuse("join_invite_only")))).toBeNull();
    expect(after(busy, read).held).toBeNull();
  });

  it("opens an invitation the player has taken", () => {
    const state = after(got({ kind: "gone" }));
    expect(viewOf(inviteDoor("e1"), state, [mine()])).toMatchObject({
      kind: "card",
      stage: "inside",
    });
  });
});
