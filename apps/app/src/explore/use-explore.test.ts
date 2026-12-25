import { NOBODY_ANSWERS, newPhone, player, server } from "#src/testing/outside.ts";
import { answered } from "#src/testing/answers.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { screen } from "#src/testing/screen.ts";
import { beforeEach, describe, expect, it } from "vitest";

const { useBoard } = await import("#src/explore/use-explore.ts");

const FIRST = "/v1/public/events";
const NEXT = "/v1/public/events?cursor=two";
const CITY = "/v1/me/preferences";
const RANKING = "/v1/questify/ranking?scope=";
const event = (id: string) => ({
  id,
  joinCode: id.toUpperCase(),
  name: { ar: null, en: id },
  statusNow: "scheduled",
});
const pageOf = (next: string | null, ...ids: string[]) =>
  answered({ events: ids.map(event), nextCursor: next });

const board = () => runHook(() => useBoard(true));
const shown = (page: Awaited<ReturnType<typeof board>>) =>
  page.now().parts?.flatMap(({ events }) => events.map(({ id }) => id));

beforeEach(() => {
  newPhone();
  player.has();
  server.says = {
    [FIRST]: pageOf("two", "a", "b"),
    [NEXT]: pageOf(null, "c"),
    "/v1/me/for-you": answered({ events: [] }),
    [CITY]: answered({ cityId: null, interestIds: [] }),
    "/v1/cities": answered({ cities: [] }),
  };
});

describe("the board of Explore", () => {
  it("is read again on return and on a pull, with the city, the ranking and the profile", async () => {
    const page = await board();
    await page.does(screen.back);
    await page.does(() => page.now().pull());
    expect([FIRST, CITY, `${RANKING}lifetime`].map(server.times)).toEqual([3, 3, 3]);
    expect(player.reload).toHaveBeenCalledTimes(3);
    expect(page.now()).toMatchObject({ pulling: false, missing: false });
    await page.does(() => page.now().ranking.setScope("month"));
    expect([FIRST, `${RANKING}month`].map(server.times)).toEqual([3, 1]);
    await page.leaves();
  });

  it("stands without the city and without the profile, and says when its events are missing", async () => {
    player.is({ status: "signed_in", me: undefined });
    server.says[CITY] = NOBODY_ANSWERS;
    const page = await board();
    expect(page.now()).toMatchObject({
      missing: false,
      city: null,
      ranking: { read: { failed: true } },
    });
    expect(shown(page)).toEqual(["a", "b"]);
    await page.leaves();
    server.says[FIRST] = NOBODY_ANSWERS;
    const empty = await board();
    expect(empty.now()).toMatchObject({ missing: true, parts: null });
    await empty.leaves();
  });

  it("says when the next page did not come, and asks for the same one again", async () => {
    server.says[NEXT] = NOBODY_ANSWERS;
    const page = await board();
    expect(page.now().more).toMatchObject({ failed: false });
    await page.does(() => page.now().more?.load());
    expect(page.now().more).toMatchObject({ failed: true, busy: false });
    server.says[NEXT] = pageOf(null, "c");
    await page.does(() => page.now().more?.load());
    expect(page.now().more).toBeNull();
    expect(shown(page)).toEqual(["a", "b", "c"]);
    await page.leaves();
  });
});
