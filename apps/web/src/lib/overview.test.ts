import {
  READINESS_KEYS,
  READINESS_LINES,
  type Inbox,
  type ReadinessItem,
  type ReadinessLine,
  type ReadinessStatus,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import { EVENT_PAGES } from "#src/lib/dashboard-nav.ts";
import { waitsIn } from "#src/lib/event-waiting.ts";
import { placesBehind, waitingOn } from "#src/lib/menu-rows.ts";
import {
  FACE,
  HOME_QUEUE_ROWS,
  QUEUE_ROWS,
  ROW_STEP,
  checklistOf,
  closingStep,
  eveningOf,
  inboxCount,
  inboxNumber,
  launchStep,
  nearLimit,
  nextRow,
  queueOf,
  queueReads,
  showsLook,
  waitingByKind,
  wrapUpOf,
  type QueueKind,
} from "#src/lib/overview.ts";

const item = (line: ReadinessLine, status: ReadinessStatus): ReadinessItem => ({
  key: line.split(".")[0] as ReadinessItem["key"],
  line,
  status,
  count: 0,
});
const listOf = (items: readonly ReadinessItem[], owner = true) =>
  checklistOf({ items: [...items] }, owner);

const INBOX: Inbox = {
  tickets: { question: 0, problem: 0, prize: 0, report_player: 0 },
  withQuestify: 0,
  joinRequests: { pending: 0, private: false },
  submissions: 0,
  flags: 0,
};

describe("the three faces of the event's page", () => {
  it("follow the event's life", () => {
    expect(FACE).toEqual({
      draft: "before",
      scheduled: "before",
      live: "live",
      ended: "after",
      archived: "after",
    });
  });
});

const asked = (query: string) => new URLSearchParams(query);

describe("the last step of making an event", () => {
  it("is shown for a draft, right after it was made and when Back leads to it", () => {
    for (const query of ["made=1", "step=look"]) {
      expect(showsLook(asked(query), { statusNow: "draft" }), query).toBe(true);
    }
    expect(showsLook(asked("step=basics"), { statusNow: "draft" })).toBe(false);
    expect(showsLook(asked(""), { statusNow: "draft" })).toBe(false);
  });

  it("never opens on an event that has players: there it would save with no press on Save", () => {
    for (const statusNow of ["scheduled", "live", "ended", "archived"] as const) {
      expect(showsLook(asked("step=look"), { statusNow }), statusNow).toBe(false);
    }
    expect(showsLook(asked("step=look"), null)).toBe(false);
  });
});

describe("the checklist", () => {
  const items = [
    item("dates.set", "done"),
    item("activation.none", "blocking"),
    item("quests.ready", "done"),
    item("rewards.soldOut", "warning"),
    item("operators.none", "blocking"),
    item("setup.notStarted", "warning"),
  ];

  it("groups what is needed, what to look at and what is ready", () => {
    const { needed, check, ready } = listOf(items);
    expect(needed.map((row) => row.item.key)).toEqual(["activation", "operators"]);
    expect(check.map((row) => row.item.key)).toEqual(["rewards"]);
    expect(ready.map((row) => row.item.key)).toEqual(["dates", "quests"]);
  });

  it("neither shows nor counts the guided setup", () => {
    const { needed, check, ready, done, total } = listOf(items);
    expect([...needed, ...check, ...ready].some((row) => row.item.key === "setup")).toBe(false);
    expect({ done, total }).toEqual({ done: 2, total: 5 });
    expect(listOf([item("setup.finished", "done")]).total).toBe(0);
  });

  it("has a verb and a place for every line that is not done, and none for one that is", () => {
    const done = /\.(set|active|ready|guestList|private|open|paired|done|finished)$/;
    for (const line of READINESS_LINES.filter((one) => !one.startsWith("setup."))) {
      const [row] = listOf([item(line, done.test(line) ? "done" : "warning")]).check;
      if (done.test(line)) {
        expect(row, line).toBeUndefined();
      } else if (line === "activation.pending") {
        expect(row, line).toMatchObject({ step: null, waitsFor: "questify" });
      } else {
        expect(row?.step, line).not.toBeNull();
        expect(row?.step?.path, line).toMatch(/^[/#]/);
      }
    }
  });

  it("offers an editor nothing the API only takes from the owner", () => {
    const rows = [...listOf(items, false).needed, ...listOf(items, false).check];
    const waits = rows.filter((row) => row.waitsFor === "owner").map((row) => row.item.key);
    expect(waits).toEqual(["activation", "operators"]);
    expect(rows.filter((row) => row.waitsFor === "owner").every((row) => row.step === null)).toBe(
      true,
    );
  });

  it("says Questify's turn to everyone while the request waits", () => {
    for (const owner of [true, false]) {
      const [row] = listOf([item("activation.pending", "warning")], owner).check;
      expect(row).toMatchObject({ step: null, waitsFor: "questify" });
    }
  });

  it("knows every item of the checklist", () => {
    // A new item needs a verb here and a page in `lib/readiness.ts`.
    expect(READINESS_KEYS).toHaveLength(13);
  });
});

const next = (items: readonly ReadinessItem[], owner = true) =>
  nextRow(listOf(items, owner))?.item.key ?? null;

describe("the checklist of an event that nobody can change now", () => {
  it("still says how it stands, and offers nothing", () => {
    const items = [item("quests.none", "blocking"), item("activation.pending", "warning")];
    const shut = checklistOf({ items }, true, true);
    expect([...shut.needed, ...shut.check].map(({ step }) => step)).toEqual([null, null]);
    expect(shut.check[0]).toMatchObject({ waitsFor: "questify" });
    expect(launchStep(shut, "draft")).toBeNull();
  });
});

describe("what to do next", () => {
  it("is the first needed line, with asking Questify last", () => {
    expect(next([item("activation.none", "blocking"), item("operators.none", "blocking")])).toBe(
      "operators",
    );
    expect(next([item("activation.none", "blocking"), item("rewards.none", "warning")])).toBe(
      "activation",
    );
    expect(next([item("dates.past", "blocking"), item("quests.none", "blocking")])).toBe("dates");
  });

  it("is the first line worth a look once Questify was asked", () => {
    expect(next([item("activation.pending", "warning"), item("rules.missing", "warning")])).toBe(
      "rules",
    );
  });

  it("skips what an editor cannot do", () => {
    const items = [
      item("activation.none", "blocking"),
      item("operators.none", "blocking"),
      item("rules.missing", "warning"),
    ];
    expect(next(items, false)).toBe("rules");
    expect(next(items.slice(0, 2), false)).toBeNull();
  });

  it("is nothing when all is ready", () => {
    expect(next([item("dates.set", "done")])).toBeNull();
    expect(next([])).toBeNull();
  });
});

describe("the main button before the launch", () => {
  const open = listOf([item("quests.none", "blocking")]);
  const ready = listOf([item("quests.ready", "done")]);

  it("is the next line of the checklist while one is open", () => {
    expect(launchStep(open, "draft")?.path).toBe("/quests?new=1");
    expect(launchStep(open, "scheduled")?.path).toBe("/quests?new=1");
  });

  it("shares a scheduled event once nothing is left, and is not there for a draft", () => {
    expect(launchStep(ready, "scheduled")).toEqual({ says: "studio.row.share", path: "/joining" });
    expect(launchStep(ready, "draft")).toBeNull();
  });
});

describe("the one button of an event in a list", () => {
  it("is what people do with an event in that state", () => {
    const paths = Object.entries(ROW_STEP).map(([status, step]) => [status, step?.path ?? null]);
    expect(Object.fromEntries(paths)).toEqual({
      draft: null,
      scheduled: "/joining",
      live: "/control",
      ended: "/prizes",
      archived: "/analytics/report",
    });
  });
});

describe("the player limit", () => {
  it("is near from 80 % on, and never without one", () => {
    expect(nearLimit(79, 100)).toBe(false);
    expect(nearLimit(80, 100)).toBe(true);
    expect(nearLimit(120, 100)).toBe(true);
    expect(nearLimit(500, null)).toBe(false);
    expect(nearLimit(0, 0)).toBe(false);
  });
});

describe("the evening's numbers", () => {
  const view = {
    counts: { players: 1204, online: 38, lowStock: 1, inbox: 2, flags: 0 },
    limit: 1500,
    feed: [],
    done: { q1: 4000, q2: 3 },
    behind: {},
  };

  it("are written with their comma, and a reward that runs low is marked", () => {
    expect(eveningOf(view, "ar")).toEqual({
      players: "1,204",
      playing: "38",
      done: "4,003",
      low: "1",
      most: "1,500",
      fills: true,
      runsLow: true,
    });
  });

  it("name no limit where there is none, and mark nothing when nothing runs low", () => {
    const quiet = { ...view, limit: null, counts: { ...view.counts, lowStock: 0 } };
    expect(eveningOf(quiet, "en")).toMatchObject({
      most: undefined,
      fills: false,
      low: "0",
      runsLow: false,
    });
  });

  it("mark the players only once the event is close to its limit", () => {
    expect(eveningOf({ ...view, limit: 2000 }, "en")).toMatchObject({
      most: "2,000",
      fills: false,
    });
  });

  it("say nothing yet while they are on their way", () => {
    expect(eveningOf(null, "en")).toEqual({
      players: null,
      playing: null,
      done: null,
      low: null,
      most: undefined,
      fills: false,
      runsLow: false,
    });
  });
});

describe("what waits for the team", () => {
  const busy = {
    ...INBOX,
    tickets: { question: 1, problem: 2, prize: 3, report_player: 4 },
    withQuestify: 9,
    joinRequests: { pending: 5, private: true },
    submissions: 6,
    flags: 7,
  };

  it("counts each kind, and leaves out what Questify holds", () => {
    expect(waitingByKind(busy)).toEqual({
      prize: 3,
      request: 7,
      join: 5,
      submission: 6,
      flag: 7,
    });
  });

  it("has one number, the Inbox's own: help, submissions and flagged cases, as the menu adds them up", () => {
    const menu = waitsIn("inbox", busy);
    expect(inboxCount(busy)).toBe(23);
    expect(inboxNumber(menu)).toBe(23);
    expect(waitingOn(menu, placesBehind(EVENT_PAGES, "inbox"))).toBe(23);
    expect(inboxCount(INBOX)).toBe(0);
    // What else the menu counts, as rewards that run low and people who ask to join, has its own number.
    expect(inboxNumber({ ...menu, rewards: 2 })).toBe(23);
  });
});

const flagsPath = (count: number) => queueReads({ ...INBOX, flags: count }, QUEUE_ROWS)[0]?.path;

describe("the lists read for the queue", () => {
  it("are none when nothing waits", () => {
    expect(queueReads(INBOX, QUEUE_ROWS)).toEqual([]);
  });

  it("stop when the rows are full, in the order things are answered", () => {
    const waiting = {
      ...INBOX,
      tickets: { question: 1, problem: 1, prize: 2, report_player: 0 },
      joinRequests: { pending: 40, private: true },
      submissions: 5,
      flags: 3,
    };
    expect(queueReads(waiting, QUEUE_ROWS)).toEqual([
      { kind: "prize", path: "/tickets?status=open&kind=prize&limit=6", room: 6 },
      { kind: "request", path: "/tickets?status=open&limit=6", room: 4 },
      { kind: "join", path: "/join-requests?limit=2", room: 2 },
    ]);
    expect(queueReads(waiting, HOME_QUEUE_ROWS)).toEqual([
      { kind: "prize", path: "/tickets?status=open&kind=prize&limit=2", room: 2 },
    ]);
  });

  it("read flagged cases before submissions, as the Inbox has them", () => {
    const waiting = { ...INBOX, submissions: 9, flags: 4 };
    expect(queueReads(waiting, QUEUE_ROWS)).toEqual([
      { kind: "flag", path: "/flags?status=open&limit=4", room: 6 },
      { kind: "submission", path: "/submissions?limit=2", room: 2 },
    ]);
  });

  it("asks for every flagged player, because they come newest first", () => {
    expect(flagsPath(12)).toBe("/flags?status=open&limit=12");
    expect(flagsPath(400)).toBe("/flags?status=open&limit=100");
  });
});

const waits = (kind: QueueKind, at: string | null) => ({ id: `${kind}-${at}`, kind, at });

describe("the queue", () => {
  it("puts kinds in their order and the oldest first inside a kind", () => {
    const rows = queueOf(
      [
        waits("submission", "2026-12-24T18:00:00Z"),
        waits("flag", "2026-12-24T18:20:00Z"),
        waits("request", "2026-12-24T17:00:00Z"),
        waits("prize", "2026-12-24T19:00:00Z"),
        waits("prize", "2026-12-24T18:30:00Z"),
        waits("join", null),
      ],
      QUEUE_ROWS,
    );
    expect(rows.map((one) => one.id)).toEqual([
      "prize-2026-12-24T18:30:00Z",
      "prize-2026-12-24T19:00:00Z",
      "request-2026-12-24T17:00:00Z",
      "join-null",
      "flag-2026-12-24T18:20:00Z",
      "submission-2026-12-24T18:00:00Z",
    ]);
  });

  it("is never longer than its rows", () => {
    const many = Array.from({ length: 20 }, (_, n) => waits("join", `2026-12-24T18:${10 + n}:00Z`));
    expect(queueOf(many, QUEUE_ROWS)).toHaveLength(QUEUE_ROWS);
    expect(queueOf(many, HOME_QUEUE_ROWS).map(({ at }) => at)).toEqual([
      "2026-12-24T18:10:00Z",
      "2026-12-24T18:11:00Z",
    ]);
  });
});

const closing = { results: "open", uncollected: 3, winnersWait: true, inbox: 2 } as const;
const OWNER = { owner: true, statusNow: "ended" } as const;
const EDITOR = { owner: false, statusNow: "ended" } as const;
const ARCHIVED = { owner: true, statusNow: "archived" } as const;
const keys = (rows: ReturnType<typeof wrapUpOf>) => rows.map((row) => [row.key, row.done]);
const revealRow = (results: "open" | "confirmed") =>
  wrapUpOf({ ...closing, results }, OWNER).find((row) => row.key === "reveal");
const placeOf = (key: "collect" | "inbox", of: Partial<Parameters<typeof wrapUpOf>[0]>) =>
  wrapUpOf({ ...closing, ...of }, OWNER).find((row) => row.key === key)?.step?.path;

describe("the wrap-up", () => {
  it("ticks itself", () => {
    expect(keys(wrapUpOf(closing, OWNER))).toEqual([
      ["confirm", false],
      ["reveal", false],
      ["collect", false],
      ["inbox", false],
    ]);
    expect(keys(wrapUpOf({ ...closing, results: "confirmed" }, OWNER)).slice(0, 2)).toEqual([
      ["confirm", true],
      ["reveal", false],
    ]);
    expect(
      wrapUpOf({ results: "revealed", uncollected: 0, winnersWait: false, inbox: 0 }, OWNER).every(
        (row) => row.done && row.step === null,
      ),
    ).toBe(true);
  });

  it("offers the reveal only once the results are confirmed", () => {
    expect(revealRow("open")?.step).toBeNull();
    expect(revealRow("confirmed")?.step).toEqual({
      says: "studio.reveal",
      path: "/prizes?edit=reveal",
    });
  });

  it("tells an editor that the first two are the owner's", () => {
    const [confirm, reveal, collect] = wrapUpOf(closing, EDITOR);
    expect(confirm).toMatchObject({ step: null, waitsFor: "owner" });
    expect(reveal).toMatchObject({ step: null, waitsFor: "owner" });
    expect(collect?.waitsFor).toBeNull();
    expect(wrapUpOf({ ...closing, results: "revealed" }, EDITOR)[0]?.waitsFor).toBeNull();
  });

  it("leads to the page that shows what is left", () => {
    expect(wrapUpOf(closing, OWNER).map((row) => row.step?.path)).toEqual([
      "/prizes",
      undefined,
      "/prizes?edit=desk",
      "/inbox",
    ]);
  });

  it("leads to the winners only while a prize for a place waits: rewards from the shop are named in Analytics", () => {
    expect(placeOf("collect", { winnersWait: true })).toBe("/prizes?edit=desk");
    expect(placeOf("collect", { winnersWait: false })).toBe("/analytics");
  });

  it("leaves out what could not be read", () => {
    const lost = { results: null, uncollected: null, winnersWait: false, inbox: null };
    expect(wrapUpOf(lost, OWNER)).toEqual([]);
    expect(wrapUpOf({ ...lost, uncollected: 2 }, OWNER).map((row) => row.key)).toEqual(["collect"]);
  });

  it("asks nothing for an archived event, whose results the server confirms no more", () => {
    expect(wrapUpOf(closing, ARCHIVED)).toEqual([]);
    expect(wrapUpOf({ ...closing, results: "confirmed" }, ARCHIVED)).toEqual([]);
  });
});

describe("the main button after the end", () => {
  it("confirms, then reveals, then opens the report", () => {
    expect(closingStep("open", OWNER).says).toBe("studio.confirmResults");
    expect(closingStep("confirmed", OWNER).says).toBe("studio.reveal");
    expect(closingStep("revealed", OWNER).path).toBe("/analytics/report");
  });

  it("is the report for an editor, for an archived event, and while the results could not be read", () => {
    expect(closingStep("open", EDITOR).path).toBe("/analytics/report");
    expect(closingStep("open", ARCHIVED).path).toBe("/analytics/report");
    expect(closingStep("confirmed", ARCHIVED).path).toBe("/analytics/report");
    expect(closingStep(null, OWNER).path).toBe("/analytics/report");
  });
});
