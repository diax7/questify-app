import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "#src/testing/screen.ts";
import { closeQuestPages, useClosedElsewhere } from "#src/event/open-pages.ts";
import { emptyQuestLists, noteQuests } from "#src/event/quest-list.ts";
import type { Quest } from "#src/event/quests-api.ts";
import { useUnheard } from "#src/seal/unheard.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";
import { runHook, type Running } from "#src/testing/run-hook.ts";

const EVENT = "event-1";
const code = (fields: Partial<Quest>) =>
  aList(aStage("souk", [aQuest("code", { points: 35, ...fields }), aQuest("palm")]));

describe("the page of a quest behind the scanner or a game", () => {
  let questId: string | undefined;
  let page: Running<boolean>;
  const told = vi.fn<(points: number) => void>();
  const closed = vi.fn(() => {
    questId = undefined;
  });

  beforeEach(async () => {
    questId = "code";
    noteQuests(EVENT, code({}));
    page = await runHook(() => {
      const { over, inFront } = useClosedElsewhere(closed);
      useUnheard(EVENT, questId, inFront, (_quest, answer) => told(answer.points));
      return over;
    });
    // The quest is finished on the page over it: the list has it at once, its seal falls a moment later.
    await page.does(screen.covered);
    await page.does(() => noteQuests(EVENT, code({ done: 1, earned: 35, state: "done" })));
  });
  afterEach(async () => {
    await page.does(screen.shown);
    await page.leaves();
    emptyQuestLists();
    vi.clearAllMocks();
  });

  it("leaves the seal to the page in front, is gone at once and tells its host when it is looked at", async () => {
    expect(told).not.toHaveBeenCalled();
    await page.does(closeQuestPages);
    expect(page.now()).toBe(true);
    expect(closed).not.toHaveBeenCalled();

    await page.does(screen.shown);
    expect(closed).toHaveBeenCalledOnce();
    expect(page.now()).toBe(false);
    expect(told).not.toHaveBeenCalled();
  });

  it("has the seal itself when the player came back before it fell", async () => {
    await page.does(screen.shown);
    expect(told).toHaveBeenCalledExactlyOnceWith(35);
    expect(closed).not.toHaveBeenCalled();
  });
});
