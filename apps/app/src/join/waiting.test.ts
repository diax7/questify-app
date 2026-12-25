import { describe, expect, it } from "vitest";
import type { Consent } from "#src/join/join-api.ts";
import { createWaiting } from "#src/join/waiting.ts";

const CONSENT: Consent = {
  cardVersion: "0.4",
  nameNotice: "staff",
  answers: { company: "Nakhla" },
  waitlist: false,
};
const CARD = "code:LANTERN";

function store() {
  let time = 1_000;
  let made = 0;
  const waiting = createWaiting(
    () => time,
    () => `ticket-${(made += 1)}`,
  );
  return { waiting, later: (ms: number) => (time += ms) };
}

describe("a join that waits for the sign-in (ADR-089)", () => {
  it("reaches its card once, after the sign-in opened for it went through", () => {
    const { waiting } = store();
    const ticket = waiting.hold(CARD, CONSENT);
    expect(waiting.take(CARD)).toBeUndefined();
    waiting.release(ticket);
    expect(waiting.take(CARD)).toEqual(CONSENT);
    expect(waiting.take(CARD)).toBeUndefined();
    waiting.release(ticket);
    expect(waiting.take(CARD)).toBeUndefined();
  });

  it("is forgotten when the person leaves the sign-in, and no later one brings it back", () => {
    const { waiting } = store();
    const ticket = waiting.hold(CARD, CONSENT);
    waiting.forget(ticket);
    waiting.release(ticket);
    expect(waiting.take(CARD)).toBeUndefined();
  });

  it("stays the card's when the finished sign-in closes behind it", () => {
    const { waiting } = store();
    const ticket = waiting.hold(CARD, CONSENT);
    waiting.release(ticket);
    waiting.forget(ticket);
    expect(waiting.take(CARD)).toEqual(CONSENT);
  });

  it("needs the ticket: an address opened with nothing in memory joins nothing", () => {
    const { waiting } = store();
    for (const ticket of [undefined, "", "ticket-1", ["ticket-1"]]) {
      waiting.release(ticket);
      expect(waiting.take(CARD)).toBeUndefined();
    }
    const ticket = waiting.hold(CARD, CONSENT);
    for (const other of [undefined, "", "ticket-9", [ticket]]) waiting.release(other);
    expect(waiting.take(CARD)).toBeUndefined();
  });

  it("is only for the card it was tapped on", () => {
    const { waiting } = store();
    waiting.release(waiting.hold(CARD, CONSENT));
    expect(waiting.take("code:OTHER2")).toBeUndefined();
    expect(waiting.take(CARD)).toEqual(CONSENT);
  });

  it("gives way to the next one: a person joins what they tapped last", () => {
    const { waiting } = store();
    const first = waiting.hold(CARD, CONSENT);
    const second = waiting.hold("invite:7", { ...CONSENT, answers: {} });
    waiting.release(first);
    expect(waiting.take(CARD)).toBeUndefined();
    waiting.release(second);
    expect(waiting.take("invite:7")).toEqual({ ...CONSENT, answers: {} });
  });

  it("ends when its card does not open within two minutes", () => {
    const { waiting, later } = store();
    waiting.release(waiting.hold(CARD, CONSENT));
    later(119_999);
    const soon = store();
    soon.waiting.release(soon.waiting.hold(CARD, CONSENT));
    soon.later(120_000);
    expect(waiting.take(CARD)).toEqual(CONSENT);
    expect(soon.waiting.take(CARD)).toBeUndefined();
  });
});
