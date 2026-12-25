import { describe, expect, it, vi } from "vitest";
import { EMPTY_EQUIPMENT, MESSAGES, NO_OVERRIDES, createTranslator } from "@questify/shared";
import type { Session } from "#src/api/session.ts";
import {
  equipmentOf,
  findPlayer,
  lockerPage,
  publicProfileSchema,
  saveProfile,
  seeItems,
  seePlayer,
} from "#src/questify/profile-api.ts";
import { levelUpMessage, levelUpOf } from "#src/questify/level.ts";

const title = { ar: "مستكشف", en: "Explorer" };
const item = {
  id: "level-2",
  kind: "frame" as const,
  name: { ar: "إطار الدرب", en: "Trail frame" },
  visualKey: "frame-01",
};
const session = (body: unknown, kind = "ok") =>
  ({ request: vi.fn().mockResolvedValue({ kind, body }) }) as unknown as Session;
const refused = (status: number) =>
  ({ request: async () => ({ kind: "error", status, message: null }) }) as unknown as Session;
describe("profile client contracts", () => {
  it("strips private fields from public DTOs and tolerates unknown shipped visuals", () => {
    const parsed = publicProfileSchema.parse({
      username: "sara",
      character: { starter: "falcon" },
      frame: item,
      title: null,
      level: { number: 2, title },
      achievements: [{ id: "events-attended", tier: "bronze" }],
      passport: [],
      identifiers: { email: "private" },
      xp: 100,
    });
    expect(Object.keys(parsed).sort()).toEqual([
      "achievements",
      "character",
      "frame",
      "level",
      "passport",
      "title",
      "username",
    ]);
    expect(
      equipmentOf({ character: null, frame: { ...item, visualKey: "future-frame" }, title: null })
        .frame?.visualKey,
    ).toBe("future-frame");
    expect(equipmentOf({ frame: 123 })).toEqual(EMPTY_EQUIPMENT);
  });
  it("tells a player who is not there from one who could not be read", async () => {
    const sara = {
      username: "sara",
      character: { starter: "falcon" },
      frame: null,
      title: null,
      level: { number: 2, title },
      achievements: [],
      passport: [],
    };
    const answers = session(sara);
    expect(await findPlayer(answers, "sara k/..")).toEqual(sara);
    expect(answers.request).toHaveBeenCalledWith({
      method: "GET",
      path: "/v1/players/sara%20k%2F..",
    });
    expect(await findPlayer(refused(404), "sara")).toBe("gone");
    expect(await findPlayer(refused(500), "sara")).toBeNull();
    expect(await findPlayer(session(null, "network"), "sara")).toBeNull();
    expect(await findPlayer(session({ username: "sara" }), "sara")).toBeNull();
  });
  it("tells whom the reader has blocked from one who is not there, by the reader's own list alone", async () => {
    const blocks = [{ username: "Sara", avatar: "fox", blockedAt: "2026-11-02T10:00:00Z" }];
    const nobody = { kind: "error", status: 404, message: null };
    const list = (answer: unknown) =>
      ({
        request: async ({ path }: { path: string }) => (path === "/v1/me/blocks" ? answer : nobody),
      }) as unknown as Session;
    const known = list({ kind: "ok", body: { blocks } });
    expect(await seePlayer(known, "sara")).toBe("blocked");
    expect(await seePlayer(known, "omar")).toBe("gone");
    expect(await seePlayer(list({ kind: "network" }), "sara")).toBe("gone");
    expect(await seePlayer(refused(500), "sara")).toBeNull();
  });
  it("never presents an unvalidated locker or acknowledges a failed request", async () => {
    expect(await lockerPage(session({ items: [{ item }], nextCursor: null }))).toBeNull();
    expect(await lockerPage(session(null, "network"))).toBeNull();
    expect(await seeItems(session(null, "network"), [item.id])).toBe(false);
    expect(await seeItems(session(null), [item.id])).toBe(true);
  });
  it("parses own event provenance alongside level items and refuses malformed source payloads", async () => {
    const source = {
      kind: "event",
      event: {
        id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",
        name: { ar: "فعالية خاصة", en: "Private event" },
      },
      presentedBy: { name: { ar: "الراعي", en: "Acme" }, tier: "gold" },
    };
    const entry = {
      item: { ...item, id: "souvenir-a" },
      earnedAt: "2026-10-25T10:20:30.123456Z",
      source,
      seen: false,
    };
    const page = await lockerPage(
      session({
        items: [entry, { ...entry, item, source: { kind: "level", level: 2 } }],
        nextCursor: null,
      }),
    );
    expect(page?.items.map((row) => row.source.kind)).toEqual(["event", "level"]);
    expect(page?.items[0]?.earnedAt).toBe(entry.earnedAt);
    expect(page?.items[0]?.source).toEqual(source);
    const untagged = { ...entry, source: { ...source, presentedBy: null } };
    expect(
      (await lockerPage(session({ items: [untagged], nextCursor: null })))?.items[0]?.source,
    ).toEqual({ ...source, presentedBy: null });
    for (const bad of [
      { kind: "event" },
      { kind: "event", event: { ...source.event, id: "bad" } },
      { kind: "event", event: source.event },
      { ...source, presentedBy: { name: { ar: "ا", en: "A" }, tier: "diamond" } },
      { ...source, presentedBy: { name: { ar: "ا" }, tier: "gold" } },
      { kind: "unknown" },
    ]) {
      expect(
        await lockerPage(session({ items: [{ ...entry, source: bad }], nextCursor: null })),
      ).toBeNull();
    }
  });
  it("preserves clear/omitted slots and server refusals, without claiming a failed save", async () => {
    const s = session(null, "error");
    const patch = { frameId: null, titleId: "level-3" };
    expect((await saveProfile(s, patch)).kind).toBe("error");
    expect(s.request).toHaveBeenCalledWith({ method: "PATCH", path: "/v1/me", body: patch });
    const paging = session({ items: [], nextCursor: null });
    await lockerPage(paging, "a+b/?");
    expect(paging.request).toHaveBeenCalledWith({
      method: "GET",
      path: "/v1/me/locker?cursor=a%2Bb%2F%3F",
    });
  });
  it("names every earned item in a distinct localized sentence", () => {
    const value = levelUpOf({
      level: 3,
      title,
      items: [
        item,
        {
          ...item,
          id: "level-3",
          kind: "title",
          name: { ar: "رفيق الدرب", en: "Trail companion" },
          visualKey: null,
        },
      ],
    });
    expect(value?.items).toHaveLength(2);
    const translator = createTranslator(MESSAGES, NO_OVERRIDES);
    for (const language of ["ar", "en"] as const) {
      const t = (key: keyof typeof MESSAGES, params?: Readonly<Record<string, string | number>>) =>
        translator(key, language, params);
      const line = levelUpMessage(t, language, value!);
      expect(line).toContain(
        `${t("level.upLine", { level: 3, title: title[language] })}. ${t("locker.rewardLine", { items: language === "ar" ? "إطار الدرب، رفيق الدرب" : "Trail frame, Trail companion" })}`,
      );
    }
  });
});
