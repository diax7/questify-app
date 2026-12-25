import { describe, expect, it } from "vitest";
import type { Category } from "#src/event/quests-api.ts";
import { lastQuest } from "#src/story/last-quest.ts";

const LAMP = { ar: "مصباح المنارة", en: "The lighthouse lamp" };
const SHELL = { ar: "الصدفة", en: "The shell" };
const line = (kind: string, questId?: string, title: typeof LAMP | null = null) => ({
  kind,
  title,
  ...(questId === undefined ? {} : { questId }),
});
/** Of a quest only what is asked for here. */
const CATEGORIES = [
  {
    quests: [
      { id: "lamp", type: "scan_qr", title: LAMP },
      { id: "shell", type: "quiz", title: SHELL },
    ],
  },
] as unknown as readonly Category[];

describe("lastQuest", () => {
  it("is the newest quest of the record, whatever else came after it", () => {
    const entries = [line("prize"), line("quest", "lamp", LAMP), line("quest", "shell", SHELL)];
    expect(lastQuest(entries, CATEGORIES)).toEqual({ type: "scan_qr", title: LAMP });
  });

  it("does not count one that was taken back again", () => {
    const entries = [
      line("removal", "lamp", LAMP),
      line("quest", "lamp", LAMP),
      line("quest", "shell", SHELL),
    ];
    expect(lastQuest(entries, CATEGORIES)?.title).toBe(SHELL);
    // It was done once more before.
    const again = [...entries.slice(0, 2), line("quest", "lamp", LAMP)];
    expect(lastQuest(again, CATEGORIES)?.title).toBe(LAMP);
  });

  it("knows its name also where the list has it no more, and its kind only from there", () => {
    expect(lastQuest([line("quest", "gone", SHELL)], CATEGORIES)).toEqual({
      type: "",
      title: SHELL,
    });
    expect(lastQuest([line("quest", "lamp")], CATEGORIES)?.title).toBe(LAMP);
  });

  it("is nothing for a record without a quest", () => {
    expect(lastQuest([line("prize"), line("quest")], CATEGORIES)).toBeNull();
    expect(lastQuest([], [])).toBeNull();
  });
});
