import { describe, expect, it, vi } from "vitest";
import { createTerms, type TermsState } from "#src/auth/terms.ts";

const OLD = { terms: "0.1", privacy: "0.1" };
const NEW = { terms: "0.2", privacy: "0.1" };

/** A read the test answers by hand, one call after another. */
function setup() {
  const answers: ((versions: typeof OLD | undefined) => void)[] = [];
  const load = vi.fn(
    () => new Promise<typeof OLD | undefined>((resolve) => void answers.push(resolve)),
  );
  const shown: TermsState[] = [];
  const terms = createTerms(load, (state) => shown.push(state));
  return { terms, load, answers, shown };
}

describe("the terms a person accepts", () => {
  it("are read once for everybody who asks while the read is on its way", async () => {
    const { terms, load, answers, shown } = setup();
    const [first, second] = [terms.read(), terms.ready()];
    expect(load).toHaveBeenCalledTimes(1);
    answers[0]?.(OLD);
    expect(await Promise.all([first, second])).toEqual([OLD, OLD]);
    expect(shown).toEqual([{ versions: OLD, failed: false }]);
    // Known now: nobody waits for a read again.
    expect(await terms.ready()).toEqual(OLD);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("can be read again after a read that brought none, or that broke", async () => {
    const { terms, load, answers, shown } = setup();
    const first = terms.read();
    answers[0]?.(undefined);
    expect(await first).toBeUndefined();
    expect(shown).toEqual([{ versions: undefined, failed: true }]);
    load.mockImplementationOnce(() => Promise.reject(new Error("the store is closed")));
    expect(await terms.ready()).toBeUndefined();
    const third = terms.read();
    answers[1]?.(OLD);
    expect(await third).toEqual(OLD);
    expect(shown.at(-1)).toEqual({ versions: OLD, failed: false });
  });

  it("become the ones the server names, and an older answer that comes later changes nothing", async () => {
    const { terms, answers, shown } = setup();
    const late = terms.read();
    terms.renew(NEW);
    answers[0]?.(OLD);
    expect(await late).toEqual(NEW);
    expect(await terms.ready()).toEqual(NEW);
    expect(shown).toEqual([{ versions: NEW, failed: false }]);
  });

  it("are read again when the server names none", async () => {
    const { terms, load, answers, shown } = setup();
    void terms.read();
    answers[0]?.(OLD);
    await terms.ready();
    terms.renew(undefined);
    expect(shown.at(-1)).toEqual({ versions: undefined, failed: false });
    expect(load).toHaveBeenCalledTimes(2);
    const waiting = terms.ready();
    answers[1]?.(NEW);
    expect(await waiting).toEqual(NEW);
  });
});
