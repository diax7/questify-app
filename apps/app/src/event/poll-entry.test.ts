import { createElement, useEffect, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "#src/testing/screen.ts";
import type { ApiRequest } from "#src/api/client.ts";
import type { AuthedResult } from "#src/api/session.ts";
import type { ChoiceList } from "#src/event/ChoiceList.tsx";
import type { PollResults } from "#src/event/PollResults.tsx";
import type { SendButton } from "#src/event/SendButton.tsx";
import { answered, refused } from "#src/testing/answers.ts";
import { aQuest } from "#src/testing/quests.ts";
import { runHook } from "#src/testing/run-hook.ts";

type Given<Part extends (props: never) => ReactNode> = Parameters<Part>[0];

/** The vote as the server has it, what it says to each ballot, what was asked and sent, and what stands there now. */
const world = vi.hoisted(() => ({
  poll: {} as Record<string, unknown>,
  says: [] as unknown[],
  read: [] as string[],
  sent: [] as unknown[],
  list: null as Given<typeof ChoiceList> | null,
  button: null as Given<typeof SendButton> | null,
  results: null as Given<typeof PollResults> | null,
}));
type Stand = "list" | "button" | "results";

/** Draws nothing, and is noted for as long as it stands there. */
function useStands<S extends Stand>(stand: S, props: (typeof world)[S]): null {
  useEffect(() => {
    world[stand] = props;
    return () => {
      world[stand] = null as (typeof world)[S];
    };
  });
  return null;
}

vi.mock("#src/api/app-session.ts", () => ({
  keyValueStore: {},
  api: {
    session: {
      request: async ({ method, path, body, headers }: ApiRequest) => {
        if (method === "GET") {
          world.read.push(path);
          return answered(world.poll);
        }
        world.sent.push({ body, key: headers?.["idempotency-key"] });
        return world.says.shift();
      },
    },
  },
}));
vi.mock("#src/event/told-cards.ts", () => ({ noteSeenPolls: async () => undefined }));
vi.mock("#src/event/EventContext.tsx", () => ({ useEvent: () => ({ eventId: "event-1" }) }));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ t: (key: string) => key, language: "en" }),
}));
vi.mock("#src/components/Loaded.tsx", () => ({
  Loaded: ({
    read,
    children,
  }: Readonly<{ read: { data: unknown }; children: (data: unknown) => ReactNode }>) =>
    read.data === null ? null : children(read.data),
}));
vi.mock("#src/components/Amount.tsx", () => ({ Amount: () => null }));
vi.mock("#src/components/AppText.tsx", () => ({ AppText: () => null }));
vi.mock("#src/components/Note.tsx", () => ({ Note: () => null }));
vi.mock("#src/components/Tag.tsx", () => ({ Tag: () => null }));
vi.mock("#src/event/ChoiceList.tsx", () => ({
  ChoiceList: (props: Given<typeof ChoiceList>) => useStands("list", props),
}));
vi.mock("#src/event/SendButton.tsx", () => ({
  SendButton: (props: Given<typeof SendButton>) => useStands("button", props),
}));
vi.mock("#src/event/PollResults.tsx", () => ({
  PollResults: (props: Given<typeof PollResults>) => useStands("results", props),
}));

const { PollEntry } = await import("#src/event/PollEntry.tsx");
const { VoteEntry } = await import("#src/event/VoteEntry.tsx");

const LOST: AuthedResult = { kind: "network" };
const text = (en: string) => ({ ar: null, en });
const pollOf = (choices: "one" | "several", mine: readonly string[] = []) => ({
  title: text("Choose a sky color"),
  points: 15,
  options: ["dusk", "dawn", "noon"].map((id) => ({ id, text: text(id) })),
  choices,
  results: "after_vote",
  closesAt: new Date(Date.now() + 3_600_000).toISOString(),
  closed: false,
  mine,
  counts: null,
  serverNow: new Date().toISOString(),
});

/** What this part draws, with a server that says this to one vote after the other. */
async function drawn(
  part: (on: Readonly<{ onPaid: () => void; onRefused: () => void }>) => ReactNode,
  poll: Record<string, unknown>,
  says: readonly AuthedResult[],
) {
  Object.assign(world, { poll, says: [...says], read: [], sent: [] });
  const onPaid = vi.fn();
  const onRefused = vi.fn();
  const card = await runHook(
    () => undefined,
    () => part({ onPaid, onRefused }),
  );
  return {
    ...card,
    onPaid,
    onRefused,
    ticks: async (...ids: readonly string[]) => {
      for (const id of ids) await card.does(() => world.list?.onChoose?.(id));
    },
    votes: () => card.does(() => world.button?.onPress()),
  };
}

/** The live poll on its card. */
const ballot = (choices: "one" | "several", ...says: readonly AuthedResult[]) =>
  drawn(
    (on) => createElement(PollEntry, { questId: "sky", card: true, ...on }),
    pollOf(choices),
    says,
  );

/** A vote on its quest's page: a live poll, or one like every other quest. */
const page = (livePoll: boolean, ...says: readonly AuthedResult[]) =>
  drawn(
    (on) =>
      createElement(VoteEntry, {
        quest: aQuest("tune", { type: "vote", livePoll }),
        timeZone: "Asia/Riyadh",
        onSeen: () => undefined,
        onPlay: () => undefined,
        ...on,
      }),
    livePoll ? pollOf("one") : { options: pollOf("one").options, mine: [] },
    says,
  );

beforeEach(() => {
  screen.shown();
  Object.assign(world, { list: null, button: null, results: null });
});

describe("a vote whose answer was lost", () => {
  it("is the same vote when the same choices are ticked again in another order", async () => {
    const card = await ballot("several", LOST, answered({ points: 15 }));
    await card.ticks("noon", "dawn");
    await card.votes();
    expect(card.onRefused).toHaveBeenCalledWith({ kind: "network" });
    expect(world.list?.chosen).toHaveLength(2);
    await card.ticks("noon", "noon");
    await card.votes();
    expect(world.sent).toHaveLength(2);
    expect(world.sent[1]).toEqual(world.sent[0]);
    expect(card.onPaid).toHaveBeenCalledOnce();
    await card.leaves();
  });

  it("takes the ballot's place once the server says that it counts, whatever is chosen now", async () => {
    const card = await ballot("one", LOST, refused(409, "already_voted"));
    await card.ticks("dusk");
    await card.votes();
    await card.ticks("dawn");
    world.poll = pollOf("one", ["dusk"]);
    await card.votes();
    expect(card.onRefused).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "refused", code: "already_voted" }),
    );
    expect(world.list).toBeNull();
    expect(world.results?.view.mine).toEqual(["dusk"]);
    expect(card.onPaid).not.toHaveBeenCalled();
    await card.leaves();
  });
});

describe("a vote on its quest's page", () => {
  it("asks for the live poll only when its quest is one", async () => {
    const live = await page(true);
    expect(world.read).toEqual(["/v1/quests/tune/poll"]);
    await live.leaves();
    const plain = await page(false);
    expect(world.read).toEqual(["/v1/quests/tune/vote"]);
    expect(world.list?.choices).toHaveLength(3);
    expect(world.button?.disabled).toBe(true);
    await plain.leaves();
  });

  it("pays the one option that was chosen last, also when the first answer was lost", async () => {
    const vote = await page(false, LOST, answered({ points: 15 }));
    await vote.ticks("dusk", "dawn");
    await vote.votes();
    expect(vote.onRefused).toHaveBeenCalledWith({ kind: "network" });
    expect(world.list?.chosen).toEqual(["dawn"]);
    await vote.votes();
    expect(world.sent).toHaveLength(2);
    expect(world.sent[0]).toEqual({ body: { optionIds: ["dawn"] }, key: expect.any(String) });
    expect(world.sent[1]).toEqual(world.sent[0]);
    expect(vote.onPaid).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ kind: "voted", points: 15 }),
    );
    await vote.leaves();
  });

  it("keeps what was chosen when the server refuses it, and says why beside the button", async () => {
    const vote = await page(false, refused(403, "quest_not_open"));
    await vote.ticks("noon");
    await vote.votes();
    const said = expect.objectContaining({ kind: "refused", code: "quest_not_open" });
    expect(vote.onRefused).toHaveBeenCalledExactlyOnceWith(said);
    expect(world.button?.refusal.refused).toEqual(said);
    expect(world.list?.chosen).toEqual(["noon"]);
    expect(vote.onPaid).not.toHaveBeenCalled();
    await vote.leaves();
  });
});
