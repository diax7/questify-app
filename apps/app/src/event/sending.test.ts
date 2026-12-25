import { describe, expect, it, vi } from "vitest";
import type { Answer } from "#src/event/sending.ts";

vi.mock("#src/api/uuid.ts", () => ({ randomUuid: () => "unused" }));

const { createSender } = await import("#src/event/sending.ts");
type Kind = Answer["kind"];

/** A sender with keys 1, 2, 3 and what it told its frame. */
function setup() {
  let count = 0;
  const told: boolean[] = [];
  const send = createSender(
    () => String((count += 1)),
    (sending) => told.push(sending),
  );
  /** Sends `content`, answered with `kind`; gives the key it went out with. */
  const keyOf = async (content: string, kind: Kind) => {
    let used = "";
    await send(content, (key) => {
      used = key;
      return Promise.resolve({ kind });
    });
    return used;
  };
  return { send, told, keyOf };
}

describe("createSender", () => {
  it("sends the same thing with the same key until the server says that it was done", async () => {
    const { keyOf } = setup();
    // The answer was lost, then the server was still at it, then it broke off: it may have paid each time.
    expect(await keyOf("ABCD", "network")).toBe("1");
    expect(await keyOf("ABCD", "failed")).toBe("1");
    expect(await keyOf("ABCD", "refused")).toBe("1");
    expect(await keyOf("ABCD", "completed")).toBe("1");
    // Done: the same code once more is another completion.
    expect(await keyOf("ABCD", "completed")).toBe("2");
  });

  it("keeps the key of each thing also while something else is tried", async () => {
    const { keyOf } = setup();
    expect(await keyOf("ABCD", "network")).toBe("1");
    expect(await keyOf("WXYZ", "wrong_code")).toBe("2");
    expect(await keyOf("ABCD", "completed")).toBe("1");
    expect(await keyOf("WXYZ", "network")).toBe("2");
  });

  it.each<Kind>(["completed", "stamped", "revealed", "voted", "quiz", "sent", "round"])(
    "takes '%s' for a yes",
    async (kind) => {
      const { keyOf } = setup();
      await keyOf("ABCD", kind);
      expect(await keyOf("ABCD", kind)).toBe("2");
    },
  );

  it("sends one thing at a time and gives nothing for a second press", async () => {
    const { send, told } = setup();
    let answer!: (value: Answer) => void;
    const first = send("ABCD", () => new Promise<Answer>((done) => (answer = done)));
    const call = vi.fn(() => Promise.resolve<Answer>({ kind: "completed" }));
    expect(await send("ABCD", call)).toBeNull();
    expect(call).not.toHaveBeenCalled();
    answer({ kind: "completed" });
    expect(await first).toEqual({ kind: "completed" });
    expect(told).toEqual([true, false]);
    expect(await send("ABCD", call)).toEqual({ kind: "completed" });
  });

  it("is free again after a call that broke off, which may have arrived", async () => {
    const { send, told, keyOf } = setup();
    await expect(send("ABCD", () => Promise.reject(new Error("broken")))).rejects.toThrow("broken");
    expect(told).toEqual([true, false]);
    expect(await keyOf("ABCD", "completed")).toBe("1");
  });
});
