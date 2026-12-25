import { MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { historyKeyOf } from "#src/lib/console-history.ts";
import { byNearness, didSomething, readOrganizerDetail } from "#src/lib/console-organizers.ts";
import { clockOf, dayOf } from "#src/lib/saudi-time.ts";

describe("the words for an audit action in the console's history", () => {
  it.each([
    ["event.suspend", "console.history.eventSuspend"],
    ["event.reactivate", "console.history.eventReactivate"],
    ["organizer.suspend", "console.history.organizerSuspend"],
    ["organizer.reactivate", "console.history.organizerReactivate"],
    ["support.opened", "console.history.supportOpened"],
    ["support.closed", "console.history.supportClosed"],
    ["console.organizer_read", "console.history.read"],
    ["console.player_ledger_read", "console.history.read"],
    ["event.create", "console.history.eventCreate"],
    ["event.duplicate", "console.history.eventDuplicate"],
    ["event.delete", "console.history.eventDelete"],
    ["event.template", "console.history.eventTemplate"],
    ["event.activation.request", "console.history.activationRequest"],
    ["event.activation.withdraw", "console.history.activationWithdraw"],
    ["event.activation.reject", "console.history.activationReject"],
    ["event.activate", "console.history.eventActivate"],
    ["event.limit", "console.history.eventLimit"],
    ["event.end", "console.history.eventEnd"],
    ["event.lifecycle", "console.history.eventLifecycle"],
    ["event.results_confirmed", "console.history.resultsConfirmed"],
    ["event.results_revealed", "console.history.resultsRevealed"],
    ["event.export", "console.history.eventExport"],
    ["event.player_ban", "console.history.playerBan"],
    ["event.player_unban", "console.history.playerUnban"],
    ["content.unpublish", "console.history.contentUnpublish"],
    ["content.republish", "console.history.contentRepublish"],
    ["organizer.create", "console.history.organizerCreate"],
    ["organizer.owner.transfer", "console.history.ownerTransfer"],
    ["organizer.member.join", "console.history.memberJoin"],
    ["organizer.member.remove", "console.history.memberRemove"],
    ["organizer.member.scope", "console.history.memberScope"],
    ["event.update", "console.history.eventEdit"],
    ["event.names.update", "console.history.eventEdit"],
    ["event.texts.update", "console.history.eventEdit"],
    ["event.branding.update", "console.history.eventEdit"],
    ["event.layout.update", "console.history.eventEdit"],
    ["event.terms.update", "console.history.eventEdit"],
    ["event.focus_set", "console.history.eventEdit"],
    ["event.join_fields.update", "console.history.eventJoin"],
    ["event.join_rules.update", "console.history.eventJoin"],
    ["event.features.update", "console.history.eventFeatures"],
    ["event.shop.update", "console.history.eventShop"],
    ["event.guests.add", "console.history.guestsChange"],
    ["event.guests.remove", "console.history.guestsChange"],
    ["category.create", "console.history.categoryChange"],
    ["category.update", "console.history.categoryChange"],
    ["category.delete", "console.history.categoryChange"],
    ["category.reorder", "console.history.categoryChange"],
    ["quest.create", "console.history.questCreate"],
    ["quest.update", "console.history.questEdit"],
    ["quest.reorder", "console.history.questEdit"],
    ["quest_item.create", "console.history.questEdit"],
    ["quest_item.update", "console.history.questEdit"],
    ["quest_item.remove", "console.history.questEdit"],
    ["quest.delete", "console.history.questDelete"],
    ["quest.qr_regenerate", "console.history.questQr"],
    ["quest.step_qr_regenerate", "console.history.questQr"],
    ["reward.create", "console.history.rewardChange"],
    ["reward.update", "console.history.rewardChange"],
    ["reward.remove", "console.history.rewardChange"],
    ["reward.codes.add", "console.history.rewardChange"],
    ["rank_prize.create", "console.history.rewardChange"],
    ["rank_prize.update", "console.history.rewardChange"],
    ["rank_prize.remove", "console.history.rewardChange"],
    ["feature_request.allow", "console.history.featureRequestAllow"],
    ["feature_request.decline", "console.history.featureRequestDecline"],
    ["organizer.member.invite_cancel", "console.history.inviteCancel"],
  ])("says %s with %s", (action, key) => {
    expect(historyKeyOf(action)).toBe(key);
    expect(MESSAGES[key as keyof typeof MESSAGES]).toBeDefined();
  });

  it.each(["event.unknown_edit", "console.read", "constructor", "__proto__", ""])(
    "has none for %j, so the stored name is shown",
    (action) => {
      expect(historyKeyOf(action)).toBeUndefined();
    },
  );
});

const detail = (history: unknown) => ({ organizer: { id: "o1", name: "Najd" }, history });

describe("what a history entry carries", () => {
  it("has both names of an organizer that got a new one, and the event it is about", () => {
    const read = readOrganizerDetail(
      detail([
        {
          id: "2",
          at: "2030-01-02T00:00:00Z",
          action: "organizer.rename",
          eventId: null,
          renamed: { from: "Najd", to: "Najd Society" },
        },
        { id: "1", at: "2030-01-01T00:00:00Z", action: "event.create", eventId: "e1" },
      ]),
    );
    expect(read?.history.map(({ renamed, eventId }) => ({ renamed, eventId }))).toEqual([
      { renamed: { from: "Najd", to: "Najd Society" }, eventId: null },
      { renamed: null, eventId: "e1" },
    ]);
  });

  it("has no names when one of them is missing", () => {
    const read = readOrganizerDetail(
      detail([
        {
          id: "1",
          at: "2030-01-01T00:00:00Z",
          action: "organizer.rename",
          renamed: { from: "Najd" },
        },
      ]),
    );
    expect(read?.history[0]?.renamed).toBeNull();
  });

  it("tells a change from an admin's look", () => {
    const read = readOrganizerDetail(
      detail([
        { id: "2", at: "2030-01-02T00:00:00Z", action: "console.organizer_read" },
        { id: "1", at: "2030-01-01T00:00:00Z", action: "event.create" },
      ]),
    );
    expect(read?.history.filter(didSomething).map(({ id }) => id)).toEqual(["1"]);
  });
});

const event = (id: string, statusNow: string, startsAt: string | null) => ({
  id,
  statusNow,
  startsAt,
  joinCode: id.toUpperCase(),
  name: { ar: null, en: id },
  suspension: null,
});

describe("an organizer's events", () => {
  it("stand with the live one first, then the next to start, then drafts, then the latest over", () => {
    const events = [
      event("later", "scheduled", "2027-01-02T13:00:00Z"),
      event("plan", "draft", null),
      event("old", "archived", "2026-01-01T13:00:00Z"),
      event("now", "live", "2026-12-23T13:00:00Z"),
      event("over", "ended", "2026-12-20T13:00:00Z"),
      event("next", "scheduled", "2026-12-29T13:00:00Z"),
      event("spring", "draft", "2027-03-09T13:00:00Z"),
    ];
    expect(byNearness(events).map(({ id }) => id)).toEqual([
      "now",
      "next",
      "later",
      "spring",
      "plan",
      "over",
      "old",
    ]);
  });
});

describe("the reason beside a history entry", () => {
  it("is read for an entry that carries one, and null for the rest", () => {
    const read = readOrganizerDetail(
      detail([
        { id: "2", at: "2030-01-02T00:00:00Z", action: "organizer.suspend", reason: "Unpaid" },
        { id: "1", at: "2030-01-01T00:00:00Z", action: "event.create" },
      ]),
    );
    expect(read?.history.map((entry) => entry.reason)).toEqual(["Unpaid", null]);
  });

  it("is null when the API sends something that is not text", () => {
    const read = readOrganizerDetail(
      detail([{ id: "1", at: "2030-01-01T00:00:00Z", action: "organizer.suspend", reason: 7 }]),
    );
    expect(read?.history[0]?.reason).toBeNull();
  });
});

describe("a moment in the console", () => {
  // Half past nine in the evening in London is half past midnight, a day later, in Riyadh.
  const late = "2026-12-24T21:30:00Z";

  it.each([
    ["en", "25 Dec 2026", "(Riyadh time)"],
    ["ar", "25", "(بتوقيت الرياض)"],
  ] as const)("is told in Saudi time and says so (%s)", (language, day, zone) => {
    const told = clockOf(late, language);
    expect(told).toContain(day);
    expect(told).toContain("00:30");
    expect(told).toContain(zone);
  });

  it("gives the day it was there when only the day is told", () => {
    expect(dayOf(late, "en")).toBe("25 Dec 2026");
    expect(dayOf(late, "ar")).toContain("25");
    expect(dayOf(late, "ar")).not.toMatch(/[٠-٩]/);
  });
});
