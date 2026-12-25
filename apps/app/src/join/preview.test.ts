import { describe, expect, it } from "vitest";
import type { Api } from "#src/api/ask-public.ts";
import type { ApiResult } from "#src/api/client.ts";
import { publicQuests, publicRules } from "#src/join/preview.ts";

const headers = new Headers();
const ok = (body: unknown): ApiResult => ({ kind: "ok", status: 200, headers, body });

function guest(answer: ApiResult) {
  const paths: string[] = [];
  const api: Api = {
    session: { request: async () => ({ kind: "signed_out" }) },
    client: {
      request: async ({ path }) => {
        paths.push(path);
        return answer;
      },
    },
  };
  return { api, paths };
}

const QUEST = {
  id: "q1",
  title: { ar: "الختم", en: "The seal" },
  description: { ar: null, en: null },
  type: "scan",
  points: 10,
};

describe("what a person may read before they join", () => {
  it("is the event's quests, in its order", async () => {
    const second = { ...QUEST, id: "q2" };
    const { api, paths } = guest(ok({ categories: [{ quests: [QUEST] }, { quests: [second] }] }));
    expect(await publicQuests(api, "EVT 1")).toEqual([QUEST, second]);
    expect(paths).toEqual(["/v1/public/events/EVT%201/quests"]);
  });

  it("tells an event without quests from an answer it cannot read", async () => {
    expect(await publicQuests(guest(ok({ categories: [] })).api, "EVT1")).toEqual([]);
    for (const body of [
      null,
      {},
      { categories: "none" },
      { categories: [{ quests: "none" }] },
      { categories: [{ quests: [{ id: "bad" }] }] },
      { categories: [{ quests: [{ ...QUEST, points: 1.5 }] }] },
    ])
      expect(await publicQuests(guest(ok(body)).api, "EVT1"), JSON.stringify(body)).toBeNull();
    expect(await publicQuests(guest({ kind: "network" }).api, "EVT1")).toBeNull();
  });

  it("is its official rules, also of a private event", async () => {
    const { api, paths } = guest(ok({ rules: { text: { en: "Rules", ar: null }, block: null } }));
    expect(await publicRules(api, "EVT1")).toEqual({
      text: { en: "Rules", ar: null },
      block: null,
    });
    expect(paths).toEqual(["/v1/public/events/EVT1/rules"]);
    expect(await publicRules(guest({ kind: "network" }).api, "EVT1")).toBeNull();
  });
});
