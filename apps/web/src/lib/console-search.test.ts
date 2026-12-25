import { afterEach, describe, expect, it, vi } from "vitest";
import { codeIn, findInConsole, playerIn } from "#src/lib/console-search.ts";

const EVENT = "7c57b3fb-db03-4ecd-9d13-0e18c56ed62c";
const ORGANIZER = "41c5ef12-effc-4962-b93d-e7e88cde7967";
const PAGES = "/ar/console";

/** Answers each path with the next answer kept for it, and remembers what was asked. */
function serve(answers: Readonly<Record<string, readonly [number, unknown]>>): string[] {
  const asked: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      asked.push(path);
      const [status, body] = answers[path] ?? [500, {}];
      return new Response(JSON.stringify(body), { status });
    }),
  );
  return asked;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a player in the console's search", () => {
  it.each([
    ["@sara", { by: "username", q: "sara" }],
    [" @سارة ", { by: "username", q: "سارة" }],
    ["player@example.com", { by: "email", q: "player@example.com" }],
    ["0512345678", { by: "phone", q: "0512345678" }],
    ["٠٥١٢٣٤٥٦٧٨", { by: "phone", q: "0512345678" }],
    ["+966 51 234 5678", { by: "phone", q: "+966512345678" }],
    ["00966512345678", { by: "phone", q: "00966512345678" }],
    ["512-345-678", { by: "phone", q: "512345678" }],
  ])("reads %s", (typed, question) => {
    expect(playerIn(typed)).toEqual(question);
  });

  it.each(["", "@", "sara", "Riyadh Expo", "SPRING24", "12345", "0412345678", "@sara smith"])(
    "leaves %j to the pages, organizers and events",
    (typed) => {
      expect(playerIn(typed)).toBeNull();
    },
  );
});

describe("a join code in the console's search", () => {
  it.each([
    ["lantern", "LANTERN"],
    [" SOUK٢٠٢٦ ", "SOUK2026"],
  ])("reads %j", (typed, code) => {
    expect(codeIn(typed)).toBe(code);
  });

  it.each(["abc", "Riyadh Expo", "سوق", "ABCDEFGHIJKLM", "a-b-c-d"])("is not %j", (typed) => {
    expect(codeIn(typed)).toBeNull();
  });
});

const organizers = (rows: readonly unknown[]) => ({ organizers: rows, nextCursor: null });

describe("what the console's search finds on the server", () => {
  it("opens the event an exact code belongs to, and asks nothing else", async () => {
    const asked = serve({ "/v1/admin/events?code=LANTERN": [200, { eventId: EVENT }] });
    const href = `${PAGES}/events/${EVENT}`;
    expect(await findInConsole("lantern", PAGES)).toEqual({
      kind: "open",
      place: { key: href, href, label: "LANTERN", icon: "calendar" },
    });
    expect(asked).toHaveLength(1);
  });

  it("lists the organizers when no event has that code", async () => {
    serve({
      "/v1/admin/events?code=OASIS": [404, { code: "not_found" }],
      "/v1/admin/organizers?q=Oasis": [200, organizers([{ id: ORGANIZER, name: "Oasis Events" }])],
    });
    expect(await findInConsole("Oasis", PAGES)).toMatchObject({
      kind: "found",
      places: [{ href: `${PAGES}/organizers/${ORGANIZER}`, label: "Oasis Events" }],
    });
  });

  it("looks for a text that cannot be a code among the organizers alone", async () => {
    const asked = serve({ "/v1/admin/organizers?q=Oasis+Events": [200, organizers([])] });
    expect(await findInConsole(" Oasis Events ", PAGES)).toEqual({ kind: "found", places: [] });
    expect(asked).toHaveLength(1);
  });

  it.each([
    ["the code cannot be looked up", { "/v1/admin/events?code=OASIS": [503, {}] }],
    ["the answer has no event", { "/v1/admin/events?code=OASIS": [200, {}] }],
    [
      "the organizers cannot be read",
      { "/v1/admin/events?code=OASIS": [404, {}], "/v1/admin/organizers?q=Oasis": [429, {}] },
    ],
  ] as const)("never says there is nothing when %s", async (_what, answers) => {
    serve(answers);
    expect(await findInConsole("Oasis", PAGES)).toEqual({ kind: "failed" });
  });
});
