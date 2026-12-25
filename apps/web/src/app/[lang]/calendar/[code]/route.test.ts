import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CardResult } from "#src/lib/event-card.ts";
import { cardFor } from "#src/lib/event-lookup.ts";
import { GET } from "#src/app/[lang]/calendar/[code]/route.ts";

vi.mock("#src/lib/event-lookup.ts", () => ({ cardFor: vi.fn() }));
const found = vi.mocked(cardFor);

const ask = (lang = "en") =>
  GET(new Request("http://localhost/en/calendar/LANTERN"), {
    params: Promise.resolve({ lang, code: "LANTERN" }),
  });

const FOUND = {
  kind: "found",
  event: {
    id: "3f1c",
    joinCode: "LANTERN",
    name: { ar: "درب الفوانيس", en: "Lantern Trail" },
    venue: { ar: "الرياض", en: "Riyadh" },
    startsAt: "2026-12-24T15:00:00.000Z",
    endsAt: "2026-12-26T20:00:00.000Z",
  },
} as unknown as CardResult;

describe("an event's calendar file", () => {
  beforeEach(() => found.mockReset());

  it("holds the event in the language asked for, and not its code", async () => {
    found.mockResolvedValue(FOUND);
    const answer = await ask("ar");
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    const text = await answer.text();
    expect(text).toContain("DTSTART:20261224T150000Z");
    expect(text).toContain("SUMMARY:درب الفوانيس");
    expect(text).toContain("LOCATION:الرياض");
    expect(text).not.toContain("LANTERN");
    expect(await (await ask()).text()).toContain("SUMMARY:Lantern Trail");
  });

  it.each([
    [{ kind: "not_found" }, 404],
    [{ kind: "throttled", wait: 60 }, 429],
    [{ kind: "unavailable" }, 503],
  ] as const)("has no file for %j", async (result, status) => {
    found.mockResolvedValue(result);
    const answer = await ask();
    expect(answer.status).toBe(status);
    expect(await answer.text()).toBe("");
  });

  it("is not found in a language the site does not speak, and asks nothing for it", async () => {
    expect((await ask("fr")).status).toBe(404);
    expect(found).not.toHaveBeenCalled();
  });
});
