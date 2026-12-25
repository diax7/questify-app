import { router } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { DEFAULT_TERMS, MESSAGES, createTranslator, type Language } from "@questify/shared";
import { describe, expect, it, vi } from "vitest";
import type { NextPlace } from "#src/climb/next-place.ts";
import { useRowPress } from "#src/climb/player-row.ts";
import type { ShownRow } from "#src/event/ranking.ts";

const spoken = vi.hoisted(() => ({ language: "en" }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "fair" }),
  useTerms: () => DEFAULT_TERMS,
}));
vi.mock("#src/i18n/provider.tsx", () => {
  const translate = createTranslator(MESSAGES);
  type Params = Parameters<typeof translate>;
  return {
    useI18n: () => ({
      language: spoken.language,
      t: (key: Params[0], params?: Params[2]) =>
        translate(key, spoken.language as Language, params),
    }),
  };
});
Object.assign(router, { push: vi.fn() });

const NOURA: ShownRow = {
  key: "noura",
  rank: 5,
  username: "noura",
  fullName: "Noura Alharbi",
  names: "username",
  avatar: "falcon",
  equipment: { character: null, title: null, frame: null },
  score: 495,
  level: 3,
  isMe: false,
  hidden: false,
};
async function pressed(
  more: Partial<ShownRow> = {},
  language: Language = "en",
  next: NextPlace | null = null,
) {
  spoken.language = language;
  const hook = await runHook(() => useRowPress({ ...NOURA, ...more }, next));
  await hook.leaves();
  return hook.now();
}

describe("a player's row on a phone", () => {
  it("is one sentence, with the name as the event shows it", async () => {
    expect((await pressed()).label).toBe("Rank 5, @noura, 495 points, Level 3");
    expect((await pressed({ names: "full_name" })).label).toBe(
      "Rank 5, Noura Alharbi, 495 points, Level 3",
    );
    expect((await pressed({ names: "both", score: null })).label).toBe(
      "Rank 5, Noura Alharbi (@noura), Level 3",
    );
    expect((await pressed({ isMe: true })).label).toBe("Rank 5, you, 495 points, Level 3");
    expect((await pressed()).said).toBeUndefined();
  });

  it("ends with what is missing to the next place on the player's own", async () => {
    const next = { place: 4, points: 86 };
    expect((await pressed({ isMe: true }, "en", next)).label).toBe(
      "Rank 5, you, 495 points, Level 3, 86 points to place 4",
    );
    expect((await pressed({ isMe: true }, "ar", next)).label).toMatch(
      /، المتبقي للمركز 4، نقاط: 86$/u,
    );
  });

  it("leads to the profile, but not to one the reader has blocked", async () => {
    const { role, open } = await pressed();
    open?.();
    expect(role).toBe("button");
    expect(Reflect.get(router, "push")).toHaveBeenCalledExactlyOnceWith({
      pathname: "/people/[username]",
      params: { username: "noura", event: "fair" },
    });
    expect(await pressed({ hidden: true })).toMatchObject({
      role: "text",
      label: "Rank 5, hidden name, Level 3",
      open: undefined,
    });
  });
});
