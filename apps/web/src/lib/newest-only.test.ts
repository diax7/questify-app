import { describe, expect, it } from "vitest";
import { newestOnly } from "#src/lib/newest-only.ts";

/** A sender whose answers the test gives by hand, in the order they were asked for. */
function byHand() {
  const sent: string[] = [];
  const answers: ((answer: string) => void)[] = [];
  const heard: string[] = [];
  const send = newestOnly<string, string>(
    (value) => {
      sent.push(value);
      return new Promise((resolve) => answers.push(resolve));
    },
    (answer, value) => heard.push(`${value}: ${answer}`),
  );
  const answer = async (text: string) => {
    answers.shift()?.(text);
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { send, sent, heard, answer };
}

describe("sending only the newest", () => {
  it("sends one value and says how it went", async () => {
    const line = byHand();
    void line.send("a");
    await line.answer("kept");
    expect(line.sent).toEqual(["a"]);
    expect(line.heard).toEqual(["a: kept"]);
  });

  it("waits for the answer, then sends the newest and never the ones between", async () => {
    const line = byHand();
    void line.send("a");
    void line.send("b");
    void line.send("c");
    expect(line.sent).toEqual(["a"]);
    await line.answer("kept");
    expect(line.sent).toEqual(["a", "c"]);
    expect(line.heard).toEqual([]);
    await line.answer("kept");
    expect(line.heard).toEqual(["c: kept"]);
  });

  it("does not stop at a refusal that a newer value has overtaken", async () => {
    const line = byHand();
    void line.send("a");
    void line.send("b");
    await line.answer("refused");
    await line.answer("kept");
    expect(line.heard).toEqual(["b: kept"]);
  });

  it("sends again after it has come to rest", async () => {
    const line = byHand();
    void line.send("a");
    await line.answer("refused");
    void line.send("b");
    await line.answer("kept");
    expect(line.sent).toEqual(["a", "b"]);
    expect(line.heard).toEqual(["a: refused", "b: kept"]);
  });
});
