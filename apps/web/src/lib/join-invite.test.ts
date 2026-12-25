import { describe, expect, it } from "vitest";
import { inviteIn } from "#src/lib/join-invite.ts";

const EVENT = {
  name: { ar: "ليالي الفوانيس", en: "Lantern Nights" },
  venue: { ar: "البوليفارد", en: null },
  joinCode: "AB12CD",
  joinMethods: ["code", "qr", "link"],
  startsAt: "2026-12-26T15:00:00Z",
  timezone: "Asia/Riyadh",
  statusNow: "scheduled",
} as const;

describe("an event's invitation", () => {
  it("speaks one language, and leads to the page in it under the address this server shares", () => {
    const invite = inviteIn(EVENT, "ar", "https://demo.example:3301");
    expect(invite.link).toBe("https://demo.example:3301/ar/e/AB12CD");
    expect(invite.name).toBe("ليالي الفوانيس");
    expect(invite.about).toMatch(/^البوليفارد · .*18:00/u);
  });

  it("says the place in its other language when it has one name, and nothing for an event without a place", () => {
    expect(inviteIn(EVENT, "en", "https://a.example").about).toMatch(/^البوليفارد · /u);
    const nowhere = inviteIn(
      { ...EVENT, venue: { ar: null, en: null } },
      "en",
      "https://a.example",
    );
    expect(nowhere.about).not.toContain("·");
  });

  it("offers only the ways the event is joined", () => {
    expect(inviteIn(EVENT, "en", "https://a.example")).toMatchObject({
      code: "AB12CD",
      byLink: true,
      byQr: true,
    });
    const listed = { ...EVENT, joinMethods: ["public_list"] } as const;
    expect(inviteIn(listed, "en", "https://a.example")).toMatchObject({
      code: null,
      byLink: false,
      byQr: false,
    });
  });

  it("knows that a draft's link opens nothing yet", () => {
    expect(inviteIn(EVENT, "en", "https://a.example").opens).toBe(true);
    expect(inviteIn({ ...EVENT, statusNow: "draft" }, "en", "https://a.example").opens).toBe(false);
  });
});
