import { describe, expect, it } from "vitest";
import { HttpError } from "#src/http-error";
import {
  FINISHES_CACHE_MS,
  FINISHES_SHOWN_MS,
  createQuestifyReader,
  refusalOf,
} from "#src/questify/admin";
import { fakePool, pgError } from "#test/support/fake-pool";

const answerOf = (error: unknown) => {
  try {
    refusalOf(error);
  } catch (thrown) {
    return thrown;
  }
  throw new Error("refusalOf returned");
};

describe("the console Questify doors' refusals (T-403b)", () => {
  it.each([
    [{ code: "QY403" }, 404, "not_found", {}],
    [{ code: "QY404" }, 404, "not_found", {}],
    [{ code: "QY409", detail: "frozen" }, 409, "questify_conflict", { reason: "frozen" }],
    [{ code: "QY422", detail: "campaignId" }, 422, "invalid_questify", { field: "campaignId" }],
    [{ code: "23514" }, 422, "invalid_questify", {}],
    [{ code: "23514", constraint: "questify_quest_xp_check" }, 422, "invalid_questify", {}],
    [
      { code: "23514", constraint: "questify_quest_interests_shape" },
      422,
      "invalid_questify",
      { field: "metric" },
    ],
  ])("answers %o as %i %s", (error, status, code, details) => {
    const answer = answerOf(error);
    expect(answer).toBeInstanceOf(HttpError);
    expect(answer).toMatchObject({ status, envelope: { code, details } });
  });

  it.each(["40P01", "42501"])("rethrows %s unchanged as a server fault", (code) => {
    const fault = Object.assign(new Error("a database fault"), { code });
    expect(answerOf(fault)).toBe(fault);
  });
});

const ADMIN = "11111111-1111-4111-8111-111111111111";
const OTHER_ADMIN = "22222222-2222-4222-8222-222222222222";
const LIST_SQL = "SELECT questify_admin_list() AS r";
const COUNT_SQL = "SELECT questify_finishes() AS r";
const quest = (id: string, campaignId: string | null) => ({ id, campaignId });
const LIST = {
  alwaysOn: [quest("always", null)],
  campaigns: [{ id: "winter", quests: [quest("first", "winter"), quest("new", "winter")] }],
};

/** The console's list over a fake database, whose count and clock a test may change on the way. */
function readerOver(state: { counts: unknown; now: number; list?: unknown }) {
  const asked: string[] = [];
  const failures: unknown[] = [];
  const { pool } = fakePool((sql) => {
    asked.push(sql);
    const answer = sql === COUNT_SQL ? state.counts : (state.list ?? LIST);
    if (answer instanceof Error) throw answer;
    return { rows: [{ r: answer }] };
  });
  const read = createQuestifyReader(pool, () => state.now, { waitMs: 5, firstMs: 20 });
  const finished = async (admin = ADMIN) => {
    const { alwaysOn, campaigns } = await read(admin, (error) => failures.push(error));
    return [...alwaysOn, ...campaigns.flatMap(({ quests }) => quests)].map((row) => [
      row.id,
      row.rhythm,
      row.finished,
    ]);
  };
  return { asked, failures, finished };
}

describe("who finished each quest (0254)", () => {
  it("says how often each quest pays and how many finished it, none for one that nobody did", async () => {
    const { finished } = readerOver({ counts: { always: 7, first: 2 }, now: 0 });
    expect(await finished()).toEqual([
      ["always", "once", 7],
      ["first", "season", 2],
      ["new", "season", 0],
    ]);
  });

  it("counts once in 30 seconds for every admin, and reads the list each time", async () => {
    const state = { counts: { always: 7 } as unknown, now: 0 };
    const { asked, finished } = readerOver(state);
    await finished();
    state.counts = { always: 8 };
    state.now = FINISHES_CACHE_MS - 1;
    expect((await finished(OTHER_ADMIN))[0]).toEqual(["always", "once", 7]);
    expect(asked).toEqual([LIST_SQL, COUNT_SQL, LIST_SQL]);
    state.now = FINISHES_CACHE_MS;
    expect((await finished())[0]).toEqual(["always", "once", 8]);
  });

  it("shows the quests without a count while there is none, and the last one for a minute when later ones fail", async () => {
    const down = new Error("the count timed out");
    const state = { counts: down as unknown, now: 0 };
    const { failures, finished } = readerOver(state);
    expect((await finished())[0]).toEqual(["always", "once", undefined]);
    expect(failures).toEqual([down]);
    state.counts = { always: 7 };
    expect((await finished())[0]).toEqual(["always", "once", 7]);
    state.counts = down;
    state.now = FINISHES_SHOWN_MS - 1;
    expect((await finished())[0]).toEqual(["always", "once", 7]);
    state.now = FINISHES_SHOWN_MS;
    expect((await finished())[0]).toEqual(["always", "once", undefined]);
    expect(failures).toEqual([down, down, down]);
  });

  it("counts nothing for a caller the list refuses", async () => {
    const { asked, finished } = readerOver({
      counts: {},
      now: 0,
      list: pgError({ code: "QY403" }),
    });
    await expect(finished()).rejects.toMatchObject({ status: 404 });
    expect(asked).toEqual([LIST_SQL]);
  });
});
