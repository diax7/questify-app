import { describe, expect, it } from "vitest";
import type { Session } from "#src/api/session.ts";
import {
  fetchDeskList,
  readyFirst,
  withSamePhotos,
  type WaitingPrize,
} from "#src/operator/desk-list.ts";
import { answered, refused } from "#src/testing/answers.ts";

const NOW = Date.parse("2030-01-01T12:00:00Z");
const SOON = "2030-01-01T12:05:00Z";
const ROW = {
  id: "cap",
  kind: "item",
  name: { ar: "قبعة", en: "Cap" },
  photoUrl: null,
  photoExpiresAt: null,
  reservedAt: "2030-01-01T11:00:00Z",
  reservedUntil: null,
  ready: false,
  offered: false,
  offerUntil: null,
  rank: null,
  source: "shop",
  player: { username: "sara", avatar: "fox", fullName: "Sara Ahmed" },
  active: true,
  hold: null,
};
const CAP: WaitingPrize = {
  id: "cap",
  kind: "item",
  name: { ar: "قبعة", en: "Cap" },
  photo: null,
  reservedAt: "2030-01-01T11:00:00Z",
  reservedUntil: null,
  ready: false,
  offered: false,
  offerUntil: null,
  rank: null,
  questReward: false,
  player: { username: "sara", avatar: "fox", fullName: "Sara Ahmed" },
  active: true,
  hold: null,
};

/** A server with one page of prizes after another. */
function desk(...pages: readonly (readonly object[])[]) {
  const paths: string[] = [];
  const request: Session["request"] = async ({ path }) => {
    paths.push(path);
    const at = paths.length - 1;
    return answered({
      items: pages[at] ?? [],
      nextCursor: at < pages.length - 1 ? `after ${at}` : null,
    });
  };
  return { paths, session: { request } };
}
const saying = (answer: ReturnType<typeof answered>) => ({ request: async () => answer });
const refusedWith = (code: string) => fetchDeskList(saying(refused(403, code)), "e1", 1);
const ids = (answer: Awaited<ReturnType<typeof fetchDeskList>>) =>
  answer.kind === "list" ? answer.list.prizes.map(({ id }) => id) : answer.kind;

describe("what waits at the desk (FR-925)", () => {
  it("is each prize, since when, whose it is and whether it can be handed over now", async () => {
    const held = { ...ROW, id: "mug", active: false, hold: "held" };
    expect(await fetchDeskList(desk([ROW, held]).session, "e 1", 1)).toEqual({
      kind: "list",
      list: { prizes: [CAP, { ...CAP, id: "mug", active: false, hold: "held" }], more: false },
    });
  });

  it("leaves out what this app cannot read, and shows the rest", async () => {
    const rows = [{ ...ROW, id: 7 }, { ...ROW, player: null }, ROW];
    expect(ids(await fetchDeskList(desk(rows).session, "e1", 1))).toEqual(["cap"]);
  });

  it("is read page after page, as far as it was asked for", async () => {
    const pages = [[ROW], [{ ...ROW, id: "mug" }], [{ ...ROW, id: "pin" }]];
    const one = desk(...pages);
    const first = await fetchDeskList(one.session, "e 1", 1);
    expect(ids(first)).toEqual(["cap"]);
    expect(first).toMatchObject({ list: { more: true } });
    const all = desk(...pages);
    const every = await fetchDeskList(all.session, "e 1", 5);
    expect(ids(every)).toEqual(["cap", "mug", "pin"]);
    expect(every).toMatchObject({ list: { more: false } });
    const path = "/v1/operator/events/e%201/desk/waiting";
    expect(all.paths).toEqual([path, `${path}?cursor=after%200`, `${path}?cursor=after%201`]);
  });

  it("never calls an answer that was cut off an empty desk", async () => {
    for (const body of [null, {}, "<html>", { items: 3 }])
      expect(await fetchDeskList(saying(answered(body)), "e1", 1)).toEqual({ kind: "network" });
  });

  it("passes on that this person works here no more, or may not hand over", async () => {
    expect(await refusedWith("not_operator")).toEqual({ kind: "removed" });
    expect(await refusedWith("ability_off")).toMatchObject({
      kind: "refused",
      code: "ability_off",
    });
  });
});

it("puts whoever stands at the desk first, and leaves the others in their order", () => {
  const [old, here, young] = ["old", "here", "young"].map((id) => ({
    ...CAP,
    id,
    ready: id === "here",
  })) as [WaitingPrize, WaitingPrize, WaitingPrize];
  expect(readyFirst([old, here, young]).map(({ id }) => id)).toEqual(["here", "old", "young"]);
});

const photo = (url: string, until = SOON) => ({ ...CAP, photo: { url, until } });
const shown = (next: WaitingPrize, before: readonly WaitingPrize[]) =>
  withSamePhotos([next], before, NOW)[0]?.photo?.url;

describe("the photo of a prize", () => {
  it("stays the one on the page while its link is good, and is a new one after that", () => {
    expect(shown(photo("new"), [photo("old")])).toBe("old");
    expect(shown(photo("new"), [photo("old", "2030-01-01T11:59:59Z")])).toBe("new");
    expect(shown(photo("new"), [])).toBe("new");
    expect(shown(photo("new"), [CAP])).toBe("new");
  });

  it("goes when the organizer takes it away", () => {
    expect(shown(CAP, [photo("old")])).toBeUndefined();
  });
});
