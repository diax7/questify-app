import { describe, expect, it } from "vitest";
import type { Feeling } from "#src/operator/feel.ts";
import { createScanner, type Look, type Reply, type Scene } from "#src/operator/scanner.ts";
import { DOUBLE_TAP_MS, HOLD_MS, LOST_HOLD_MS, NOTHING_SEEN } from "#src/operator/station-flow.ts";

type Shown = Readonly<{ look: Look; word: string }>;
const code = (letter: string) => letter.repeat(49) + "Q";
const [NOURA, SARA] = [code("N"), code("S")];
const counted = (word = "+50"): Reply<Shown> => ({ kind: "shown", shown: { look: "green", word } });
const LOST: Shown = { look: "lost", word: "Not counted" };

/** A scanner with a server that answers when the test says so; it may open with an answer on it. */
function stage(answered = false) {
  const scenes: Scene<Shown>[] = [];
  const felt: Feeling[] = [];
  const sent: Array<Readonly<{ code: string; key: string; again: boolean }>> = [];
  const answers: Array<(reply: Reply<Shown> | Error) => void> = [];
  const memory = { current: NOTHING_SEEN };
  let now = 0;
  let keys = 0;
  const scanner = createScanner<Shown>(
    () => ({
      memory,
      send: (one, key, again) => {
        sent.push({ code: one, key, again });
        return new Promise((resolve, reject) => {
          answers.push((reply) => (reply instanceof Error ? reject(reply) : resolve(reply)));
        });
      },
      stray: () => ({ look: "red", word: "Unknown code" }),
      lost: (why) => ({ look: "lost", word: why ?? "Not counted" }),
      publish: (scene) => scenes.push(scene),
      feel: (feeling) => felt.push(feeling),
      now: () => now,
      fresh: () => `k${(keys += 1)}`,
    }),
    answered,
  );
  return {
    scenes,
    felt,
    sent,
    scanner,
    scene: () => scenes.at(-1),
    later: (ms: number) => {
      now += ms;
    },
    read: (one: string, practice = false) => scanner.read(one, "station", practice),
    /** The server answers the oldest question, and the page has drawn it. */
    answer: async (reply: Reply<Shown> | Error) => {
      answers.shift()?.(reply);
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

describe("one scan", () => {
  it("is felt when the code is read, and seen, heard and felt when it is answered", async () => {
    const at = stage();
    void at.read(` ${NOURA} `);
    expect(at.scene()).toEqual({ checking: true, shown: null });
    expect(at.felt).toEqual(["read"]);
    await at.answer(counted());
    expect(at.scene()).toEqual({ checking: false, shown: { look: "green", word: "+50" } });
    expect(at.felt).toEqual(["read", "green"]);
    expect(at.sent).toEqual([{ code: NOURA, key: "k1", again: false }]);
  });

  it("says so at once for something that is no player's code, and asks nobody", () => {
    const at = stage();
    void at.read("https://example.com/menu");
    expect(at.scene()?.shown).toEqual({ look: "red", word: "Unknown code" });
    expect(at.felt).toEqual(["red"]);
    expect(at.sent).toEqual([]);
  });

  it("stays on the screen until another code is read or someone taps", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer(counted());
    at.later(60_000);
    expect(at.scene()?.shown?.word).toBe("+50");
    at.scanner.clear();
    expect(at.scene()).toEqual({ checking: false, shown: null });
  });

  it("is not wiped by the second half of a double tap that was meant for the one before", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer(counted());
    at.later(DOUBLE_TAP_MS - 1);
    at.scanner.clear();
    expect(at.scene()?.shown?.word).toBe("+50");
    at.later(1);
    at.scanner.clear();
    expect(at.scene()?.shown).toBeNull();
  });
});

describe("one after another", () => {
  it("takes the old answer away the moment the next code is read, so it is never the next person's", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer(counted());
    at.later(HOLD_MS);
    void at.read(SARA);
    expect(at.scene()).toEqual({ checking: true, shown: null });
  });

  it("holds a new answer long enough to be seen, then takes the phone that already waits in the picture", async () => {
    const at = stage();
    void at.read(NOURA);
    void at.read(SARA);
    expect(at.sent).toHaveLength(1);
    await at.answer(counted());
    at.later(HOLD_MS - 1);
    void at.read(SARA);
    expect(at.scene()?.shown?.word).toBe("+50");
    at.later(1);
    void at.read(SARA);
    expect(at.sent.map(({ code: one }) => one)).toEqual([NOURA, SARA]);
  });

  it("lets a tap end that wait", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer(counted());
    at.later(DOUBLE_TAP_MS);
    at.scanner.clear();
    void at.read(SARA);
    expect(at.sent).toHaveLength(2);
  });

  it("scans twenty people in a row, each once, however often the camera sees them", async () => {
    const at = stage();
    for (let person = 0; person < 20; person += 1) {
      const one = code(String.fromCodePoint(65 + person));
      for (let frame = 0; frame < 6; frame += 1) void at.read(one);
      await at.answer(counted());
      for (let frame = 0; frame < 6; frame += 1) void at.read(one);
      at.later(HOLD_MS + 400);
    }
    expect(at.sent).toHaveLength(20);
    expect(new Set(at.sent.map(({ key }) => key)).size).toBe(20);
    expect(at.felt.filter((feeling) => feeling === "green")).toHaveLength(20);
  });
});

describe("no answer", () => {
  it.each<[string, Reply<Shown> | Error]>([
    ["the connection failed", { kind: "lost" }],
    ["the call broke", new Error("socket closed")],
  ])(
    "%s: it did not count, and the same code goes out again under its key",
    async (_why, reply) => {
      const at = stage();
      void at.read(NOURA);
      await at.answer(reply);
      expect(at.scene()?.shown).toEqual(LOST);
      expect(at.felt).toEqual(["read", "lost"]);
      at.later(LOST_HOLD_MS);
      void at.read(NOURA);
      expect(at.sent.map(({ key, again }) => [key, again])).toEqual([
        ["k1", false],
        ["k1", true],
      ]);
    },
  );

  it("stands longer than any other answer, so whoever walks on is still stopped", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer({ kind: "lost" });
    at.later(LOST_HOLD_MS - 1);
    void at.read(SARA);
    void at.read(NOURA);
    expect(at.scene()).toEqual({ checking: false, shown: LOST });
    at.later(1);
    void at.read(SARA);
    expect(at.sent.map(({ code: one }) => one)).toEqual([NOURA, SARA]);
  });

  it("does not ask again and again for a phone held up after a no, but does at once after a tap", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer({ kind: "refused" });
    expect(at.scene()?.shown?.look).toBe("lost");
    at.later(LOST_HOLD_MS);
    void at.read(NOURA);
    expect(at.sent).toHaveLength(1);
    at.scanner.clear();
    void at.read(NOURA);
    // Under a new key: the old one would only bring the same no.
    expect(at.sent.map(({ key, again }) => [key, again])).toEqual([
      ["k1", false],
      ["k2", false],
    ]);
  });

  it("keeps the key of a lost scan when the next try is turned away before anybody looked at it", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer({ kind: "lost" });
    at.later(LOST_HOLD_MS);
    void at.read(NOURA);
    await at.answer({ kind: "refused", why: "Accept the new terms.", open: true });
    at.later(LOST_HOLD_MS);
    // It does not go out by itself either: someone has to do something first.
    void at.read(NOURA);
    expect(at.sent).toHaveLength(2);
    at.scanner.clear();
    void at.read(NOURA);
    expect(at.sent.map(({ key, again }) => [key, again])).toEqual([
      ["k1", false],
      ["k1", true],
      ["k1", true],
    ]);
  });
});

/** Noura's code, sent once and never answered. */
async function unanswered() {
  const at = stage();
  void at.read(NOURA);
  await at.answer({ kind: "lost" });
  at.later(LOST_HOLD_MS);
  return at;
}

describe("the same code again after no answer", () => {
  it("leaves 'not counted' on the screen until the server has spoken: no picture in between", async () => {
    const at = await unanswered();
    const from = at.scenes.length - 1;
    void at.read(NOURA);
    expect(at.scene()).toEqual({ checking: true, shown: LOST });
    await at.answer(counted());
    expect(at.scenes.slice(from).map(({ shown }) => shown?.word)).toEqual([
      "Not counted",
      "Not counted",
      "+50",
    ]);
  });

  it("is the very same word for as long as nobody answers, so nothing on the screen flickers", async () => {
    const at = await unanswered();
    const first = at.scene()?.shown;
    for (let time = 0; time < 3; time += 1) {
      void at.read(NOURA);
      expect(at.scene()?.shown).toBe(first);
      await at.answer({ kind: "lost" });
      expect(at.scene()).toEqual({ checking: false, shown: LOST });
      expect(at.scene()?.shown).toBe(first);
      at.later(LOST_HOLD_MS);
    }
    // Every try that came to nothing is still heard and felt.
    expect(at.felt.filter((feeling) => feeling === "lost")).toHaveLength(4);
  });

  it("takes it away for the next person at once, and the first one's answer is not waited for", async () => {
    const at = await unanswered();
    void at.read(SARA);
    expect(at.scene()).toEqual({ checking: true, shown: null });
    await at.answer({ kind: "lost" });
    at.later(LOST_HOLD_MS);
    void at.read(NOURA);
    expect(at.scene()).toEqual({ checking: true, shown: null });
  });

  it("goes with a tap, and does not come back while the scan is still being checked", async () => {
    const at = await unanswered();
    void at.read(NOURA);
    at.later(DOUBLE_TAP_MS);
    at.scanner.clear();
    expect(at.scene()).toEqual({ checking: true, shown: null });
    await at.answer(counted());
    expect(at.scene()?.shown?.word).toBe("+50");
  });

  it("does not stand while a scan the server turned away is asked anew", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer({ kind: "refused" });
    at.later(LOST_HOLD_MS);
    at.scanner.clear();
    void at.read(NOURA);
    expect(at.scene()).toEqual({ checking: true, shown: null });
  });
});

describe("what follows from an answer", () => {
  it("follows it: today's count moves only once the green stands on the screen, and never without one", async () => {
    const at = stage();
    const seen: unknown[] = [];
    const after = () => void seen.push(at.scene()?.shown?.word);
    void at.read(NOURA);
    await at.answer({ kind: "lost" });
    expect(seen).toEqual([]);
    at.later(LOST_HOLD_MS);
    void at.read(NOURA);
    expect(seen).toEqual([]);
    await at.answer({ ...counted(), after } as Reply<Shown>);
    expect(seen).toEqual(["+50"]);
  });

  it("follows it also on a page that was left: the server has counted it all the same", async () => {
    const at = stage();
    const leave = at.scanner.enter();
    const seen: string[] = [];
    void at.read(NOURA);
    leave();
    await at.answer({ ...counted(), after: () => void seen.push("counted") } as Reply<Shown>);
    expect(seen).toEqual(["counted"]);
    expect(at.felt).toEqual(["read"]);
  });
});

describe("the page around it", () => {
  it("says why when the server gives its reason for a no", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer({ kind: "refused", why: "Too many scans. Wait a moment." });
    expect(at.scene()?.shown).toEqual({ look: "lost", word: "Too many scans. Wait a moment." });
  });

  it("does not let a double tap on the last page wipe the answer this one opens with", () => {
    const at = stage(true);
    at.scanner.clear();
    expect(at.scenes).toEqual([]);
    at.later(DOUBLE_TAP_MS);
    at.scanner.clear();
    expect(at.scene()).toEqual({ checking: false, shown: null });
  });

  it("holds the answer a page opens with like any other, so the last hand-over is seen", () => {
    const at = stage(true);
    void at.read(SARA);
    expect(at.sent).toEqual([]);
    at.later(HOLD_MS);
    void at.read(SARA);
    expect(at.sent).toHaveLength(1);
  });

  it("frees the picture when the page takes the answer over", async () => {
    const at = stage();
    void at.read(NOURA);
    await at.answer({ kind: "taken" });
    expect(at.scene()).toEqual({ checking: false, shown: null });
    expect(at.felt).toEqual(["read"]);
  });

  it("shows, sounds and buzzes nothing on a page that was left, and still keeps the key", async () => {
    const at = stage();
    const leave = at.scanner.enter();
    void at.read(NOURA);
    leave();
    const before = at.scenes.length;
    await at.answer({ kind: "lost" });
    expect(at.scenes).toHaveLength(before);
    expect(at.felt).toEqual(["read"]);
    at.scanner.enter();
    void at.read(NOURA);
    expect(at.sent.map(({ key }) => key)).toEqual(["k1", "k1"]);
  });

  it("sends practice scans without a key", async () => {
    const at = stage();
    void at.read(NOURA, true);
    await at.answer(counted());
    expect(at.sent).toEqual([{ code: NOURA, key: "", again: false }]);
  });
});
