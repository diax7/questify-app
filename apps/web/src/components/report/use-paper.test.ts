import { describe, expect, it, vi } from "vitest";
import { sourcesOf } from "#src/components/report/use-paper.ts";

type Reads = Parameters<typeof sourcesOf>[0];

/** Every read of the paper: a new one is missing here until the type says so. */
const OTHERS = {
  report: true,
  activity: true,
  participation: true,
  quests: true,
  done: true,
  economy: true,
  list: true,
  shelf: true,
  sponsors: true,
  prizes: true,
  results: true,
  items: true,
} satisfies Record<Exclude<keyof Reads, "souvenirs">, true>;

const came = (value: string) => ({
  state: { kind: "ready", value, at: new Date("2030-01-02T20:00:00Z"), late: false },
  reload: vi.fn(),
});
/** The server's "not found", and an answer that did not come. */
const refused = { state: { kind: "failed", gone: true }, reload: vi.fn() };
const lost = { state: { kind: "failed" }, reload: vi.fn() };

/** The paper when everything came but these. */
const paper = (but: Partial<Record<keyof Reads, unknown>>) =>
  sourcesOf({
    ...Object.fromEntries([...Object.keys(OTHERS), "souvenirs"].map((key) => [key, came(key)])),
    ...but,
  } as unknown as Reads);

describe("the paper", () => {
  it("is there with everything that came", () => {
    const { read, values } = paper({});
    expect(read.state.kind).toBe("ready");
    expect(values).toMatchObject({ report: "report", souvenirs: "souvenirs", items: "items" });
  });

  it("is there without souvenirs for Questify's support, who may not see them", () => {
    const { read, values } = paper({ souvenirs: refused });
    expect(read.state.kind).toBe("ready");
    expect(values?.souvenirs.rules).toEqual([]);
    expect(values).toMatchObject({ report: "report", sponsors: "sponsors" });
  });

  it("is missing as a whole when the souvenirs did not come", () => {
    const { read, values } = paper({ souvenirs: lost });
    expect([read.state.kind, values]).toEqual(["failed", null]);
  });

  it.each(Object.keys(OTHERS))(
    "is missing as a whole without its %s, for whatever reason",
    (key) => {
      for (const read of [refused, lost]) {
        const { read: all, values } = paper({ [key]: read });
        expect([all.state.kind, values]).toEqual(["failed", null]);
      }
    },
  );
});
