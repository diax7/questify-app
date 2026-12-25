import { describe, expect, it } from "vitest";
import {
  admit,
  dealtWith,
  forget,
  keyFor,
  NOTHING_SEEN,
  PENDING_MS,
  REPEAT_MS,
  settled,
  type Admission,
  type ScanMemory,
} from "#src/operator/station-flow.ts";

const CODE = "A".repeat(49) + "Q";
const OTHER = "B".repeat(49) + "Q";
const NOW = 1_000_000;
const AT = "station-1";

type Read = Parameters<typeof admit>[1];
const read = (fields: Partial<Read> = {}): Read => ({
  code: CODE,
  place: AT,
  practice: false,
  now: NOW,
  busy: false,
  ...fields,
});
const seen = (fields: Partial<ScanMemory["seen"][number]> = {}): ScanMemory => ({
  ...NOTHING_SEEN,
  seen: [{ code: CODE, place: AT, at: NOW - 1000, ...fields }],
});

/** How often codes were sent when the camera reads them in turn, every so many milliseconds. */
function sentOf(codes: readonly string[], every: number, until: number): readonly string[] {
  let memory = NOTHING_SEEN;
  const sent: string[] = [];
  for (let now = 0, turn = 0; now <= until; now += every, turn += 1) {
    const code = codes[turn % codes.length] ?? "";
    const next = admit(memory, read({ code, now }));
    memory = next.memory;
    if (next.action === "send") sent.push(code);
  }
  return sent;
}

describe("admit", () => {
  it.each<[string, ScanMemory, Partial<Read>, Admission["action"]]>([
    ["a first read of a player's code", NOTHING_SEEN, {}, "send"],
    ["a read that cannot be a player's code", NOTHING_SEEN, { code: "hello" }, "invalid"],
    ["a read while another is answered", NOTHING_SEEN, { busy: true }, "busy"],
    ["the same code held up", seen(), {}, "repeat"],
    ["the same code held up while another is answered", seen(), { busy: true }, "repeat"],
    ["the same code once it was gone for five seconds", seen({ at: NOW - REPEAT_MS }), {}, "send"],
    ["the same code at another station", seen({ place: "station-2" }), {}, "send"],
    ["another code right after", seen({ code: OTHER }), {}, "send"],
    ["the same code after practice mode changed", seen(), { practice: true }, "send"],
  ])("%s", (_name, memory, fields, action) => {
    expect(admit(memory, read(fields)).action).toBe(action);
  });

  it("counts a code held up for twelve seconds once", () => {
    expect(sentOf([CODE], 100, 12_000)).toEqual([CODE]);
  });

  it("counts two phones held up side by side once each, however long they stay", () => {
    expect(sentOf([CODE, OTHER], 50, 20_000)).toEqual([CODE, OTHER]);
  });

  it("does not remember a read it turned away, so it has its turn a moment later", () => {
    const { memory } = admit(seen({ code: OTHER }), read({ busy: true }));
    expect(memory.seen.map(({ code }) => code)).toEqual([OTHER]);
    expect(admit(memory, read({ now: NOW + 100 })).action).toBe("send");
  });

  it("forgets the codes when practice is left, so the one still in the picture counts for real", () => {
    const practised = admit(NOTHING_SEEN, read({ practice: true })).memory;
    expect(admit(practised, read({ now: NOW + 100, practice: true })).action).toBe("repeat");
    expect(admit(practised, read({ now: NOW + 100 })).action).toBe("send");
  });

  it("lets go of codes that are gone, so the memory of a long evening stays small", () => {
    let memory = NOTHING_SEEN;
    for (let person = 0; person < 300; person += 1) {
      const code = String(person).padStart(50, "p");
      memory = admit(memory, read({ code, now: person * 3_000 })).memory;
    }
    expect(memory.seen.length).toBeLessThanOrEqual(2);
  });
});

const never = () => {
  throw new Error("a new key was made");
};
const fresh = () => "new";

describe("keyFor", () => {
  const scan = { code: CODE, place: AT };
  /** A real scan that got no answer. */
  const lost = forget(keyFor(NOTHING_SEEN, scan, NOW, () => "k1").memory, scan);

  it("sends a scan that was never answered again under its first key", () => {
    expect(keyFor(NOTHING_SEEN, scan, NOW, fresh)).toMatchObject({ key: "new", again: false });
    expect(keyFor(lost, scan, NOW + 5_000, never)).toMatchObject({ key: "k1", again: true });
  });

  it("keeps that key while other people are scanned in between", () => {
    const next = { code: OTHER, place: AT };
    const second = keyFor(lost, next, NOW + 1_000, () => "k2");
    expect(second.key).toBe("k2");
    expect(keyFor(settled(second.memory, next), scan, NOW + 9_000, never).key).toBe("k1");
  });

  it("makes a new one at another station, after an answer, and once the queue has long moved on", () => {
    expect(keyFor(lost, { ...scan, place: "station-2" }, NOW, fresh).key).toBe("new");
    expect(keyFor(settled(lost, scan), scan, NOW + 1_000, fresh).key).toBe("new");
    expect(keyFor(lost, scan, NOW + PENDING_MS, fresh).key).toBe("new");
  });

  it("gives a practice scan no key, and leaves the real ones as they are", () => {
    const practice = { ...lost, practice: true };
    const { key, memory } = keyFor(practice, scan, NOW, never);
    expect(key).toBe("");
    expect(keyFor({ ...memory, practice: false }, scan, NOW + 1_000, never).key).toBe("k1");
  });
});

describe("dealtWith", () => {
  it("lets nobody be scanned anew just because their phone is still in the picture", () => {
    const scan = { code: CODE, place: AT };
    const memory = dealtWith(NOTHING_SEEN, scan, NOW);
    expect(admit(memory, read({ now: NOW + REPEAT_MS - 1 })).action).toBe("repeat");
    expect(admit(memory, read({ now: NOW + REPEAT_MS })).action).toBe("send");
    expect(admit(memory, read({ code: OTHER, now: NOW + 1 })).action).toBe("send");
  });
});
